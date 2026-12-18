import base64
import io
import json
import os
import re
from typing import Any

import httpx
from pypdf import PdfReader

from schemas import BillLineItem
from services.chat_assistant import GEMINI_MODELS, gemini_target, get_gemini_key
from services.regulatory_db import PACKAGE_BENCHMARKS


def _infer_category(desc: str) -> str:
    low = desc.lower()
    if re.search(r"\b(room|ward|bed|nursing)\b", low):
        return "ICU Bed" if re.search(r"\bicu\b", low) else "Room & Nursing"
    if re.search(r"\b(stent|implant|prosthesis)\b", low):
        return "Implant / Device"
    if re.search(r"\b(surgeon|doctor|consultation|anesthesia)\b", low):
        return "Doctor Fee"
    if re.search(r"\b(cath lab|surgery|operation theatre|ot|ptca|procedure)\b", low):
        return "Procedure"
    if re.search(r"\b(echo|ecg|usg|ct|cbc|troponin|ns1|lab|test|panel)\b", low):
        return "Diagnostics"
    if re.search(r"\b(gloves|ppe|mask|masks|sanitizer|cotton|gauze|apron|consumable|consumables)\b", low):
        return "Consumables"
    if re.search(r"\b(registration|admission|housekeeping|dietician|attendant|biomedical|administrative)\b", low):
        return "Administrative"
    if re.search(r"\b(pharmacy|medicine|medications|tablet|injection|iv|fluid|fluids)\b", low):
        return "Pharmacy"
    if re.search(r"\b(platelet|blood|sdp)\b", low):
        return "Blood Bank"
    return "Hospital Service"


def _infer_benchmark_key(full_text: str) -> str:
    low = full_text.lower()
    for key, pkg in PACKAGE_BENCHMARKS.items():
        if any(kw in low for kw in pkg["keywords"]):
            return key
    return "cardiac_ptca"


def extract_bill_from_text(text: str) -> dict[str, Any]:
    """Parse raw hospital bill text into structured hospital metadata and line items."""
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    hospital_name = "Uploaded Indian Hospital Bill"
    for ln in lines[:5]:
        if any(w in ln.lower() for w in ("hospital", "clinic", "institute", "heart", "care", "medical")):
            hospital_name = ln[:100]
            break

    items: list[BillLineItem] = []
    # Match lines ending with an amount like "Rs 82,000", "₹ 18,500.00", or ", 6500"
    amount_pattern = re.compile(
        r"^(?:(\d{4}-\d{2}-\d{2}|\d{2}/\d{2}/\d{4})\s*[-|, ]\s*)?"
        r"(.{4,120}?)\s*(?:[-:|,]|\s{2,})\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)\s*$",
        re.IGNORECASE,
    )

    skip_exact = {
        "total",
        "grand total",
        "subtotal",
        "net payable",
        "amount payable",
        "gst total",
        "discount",
        "balance",
        "amount",
    }
    metadata_prefixes = (
        "invoice no",
        "bill no",
        "uhid",
        "ipd",
        "gstin",
        "phone",
        "mobile",
        "age",
        "admission date",
        "discharge date",
        "patient",
        "bed no",
        "ward no",
        "page",
    )

    def _is_ignored(desc_text: str) -> bool:
        low = desc_text.lower().strip()
        if low in skip_exact or len(low) < 3:
            return True
        if any(low.startswith(p) for p in metadata_prefixes + tuple(skip_exact)):
            return True
        return False

    def _extract_qty(desc_text: str) -> int:
        qm = re.search(r"(\d+)\s*days?", desc_text, re.IGNORECASE)
        if qm:
            return max(1, min(60, int(qm.group(1))))
        return 1

    idx = 1
    for ln in lines:
        m = amount_pattern.match(ln)
        if not m:
            continue
        date_val = m.group(1) or "2026-12-15"
        desc = m.group(2).strip(" -:|,")
        raw_amt = m.group(3).replace(",", "")
        try:
            amt = float(raw_amt)
        except ValueError:
            continue
        if amt <= 0 or _is_ignored(desc):
            continue
        items.append(
            BillLineItem(
                id=f"U{idx}",
                date=date_val,
                category=_infer_category(desc),
                description=desc,
                quantity=_extract_qty(desc),
                billed_amount=amt,
            )
        )
        idx += 1

    # Fallback if user pasted plain lines without clear separators
    if not items:
        simple_amt = re.compile(r"(.{4,90}?)\s+(?:₹|rs\.?)?\s*([\d,]{3,9}(?:\.\d{1,2})?)$", re.IGNORECASE)
        for ln in lines:
            m = simple_amt.match(ln)
            if not m:
                continue
            desc = m.group(1).strip()
            if _is_ignored(desc):
                continue
            amt = float(m.group(2).replace(",", ""))
            if amt > 0:
                items.append(
                    BillLineItem(
                        id=f"U{idx}",
                        date="2026-12-15",
                        category=_infer_category(desc),
                        description=desc,
                        quantity=_extract_qty(desc),
                        billed_amount=amt,
                    )
                )
                idx += 1

    benchmark_key = _infer_benchmark_key(text)
    present_doc_ids = ["stg_discharge"]
    low = text.lower()
    if "ecg" in low:
        present_doc_ids.append("stg_ecg")
    if "angiography" in low or "angio" in low:
        present_doc_ids.append("stg_angio")
    if "ns1" in low:
        present_doc_ids.append("stg_ns1")
    if "usg" in low or "ultrasound" in low:
        present_doc_ids.append("stg_usg")

    return {
        "hospital_name": hospital_name,
        "patient_alias": "Uploaded Patient Record",
        "admission_days": 3,
        "benchmark_key": benchmark_key,
        "present_doc_ids": present_doc_ids,
        "items": items,
    }


async def _gemini_ocr_image(content: bytes, mime_type: str) -> str | None:
    """Use Gemini Vision API if GEMINI_API_KEY is configured to extract text from a bill photo."""
    api_key = get_gemini_key()
    if not api_key:
        return None
    b64 = base64.b64encode(content).decode("ascii")
    prompt = (
        "Extract the hospital name and every itemized billing row from this hospital bill image. "
        "Output one line per item strictly in the format: 'Item Description | Amount'. "
        "Do not include the Grand Total line."
    )
    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": prompt},
                    {"inlineData": {"mimeType": mime_type, "data": b64}},
                ],
            }
        ]
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            for model in GEMINI_MODELS:
                endpoint, headers = gemini_target(api_key, model)
                resp = await client.post(endpoint, headers=headers, json=payload)
                if resp.status_code == 200:
                    return resp.json()["candidates"][0]["content"]["parts"][0]["text"]
    except Exception:
        return None
    return None


async def parse_uploaded_file(filename: str, content: bytes) -> dict[str, Any]:
    """Extract text from uploaded PDF, TXT/CSV, or image bill and parse line items."""
    ext = os.path.splitext(filename.lower())[1]
    extracted_text = ""

    if ext == ".pdf":
        reader = PdfReader(io.BytesIO(content))
        pages = [page.extract_text() or "" for page in reader.pages]
        extracted_text = "\n".join(pages)
    elif ext in {".png", ".jpg", ".jpeg", ".webp"}:
        mime = "image/png" if ext == ".png" else "image/jpeg"
        ocr_text = await _gemini_ocr_image(content, mime)
        if ocr_text:
            extracted_text = ocr_text
        else:
            raise ValueError(
                "Image OCR is currently unavailable. "
                "Please upload a selectable-text PDF or .txt bill, or paste the bill lines directly."
            )
    else:
        extracted_text = content.decode("utf-8", errors="ignore")

    parsed = extract_bill_from_text(extracted_text)
    if not parsed["items"]:
        raise ValueError(
            "Could not detect itemized billing rows with rupee amounts in the uploaded file. "
            "Try formatting each line as 'Description | Amount' or select one of the sample bills."
        )
    return parsed
