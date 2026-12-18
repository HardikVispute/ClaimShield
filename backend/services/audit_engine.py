import json
import os
import re
from typing import Any

import httpx

from schemas import AuditedLineItem, BillLineItem, SchemeType, StgDocumentCheck
from services.chat_assistant import GEMINI_MODELS, gemini_target, get_gemini_key
from services.regulatory_db import (
    FAIR_CATEGORY_RATES,
    IRDAI_NON_PAYABLE_KEYWORDS,
    NPPA_PRICE_CAPS,
    PACKAGE_BENCHMARKS,
)


def _match_irdai_non_payable(desc_lower: str) -> str | None:
    for kw, citation in IRDAI_NON_PAYABLE_KEYWORDS.items():
        if re.search(rf"\b{re.escape(kw)}s?\b", desc_lower):
            return citation
    return None


def _match_nppa_cap(desc_lower: str) -> tuple[float, str] | None:
    for kw, info in NPPA_PRICE_CAPS.items():
        if re.search(rf"\b{re.escape(kw)}s?\b", desc_lower):
            return float(info["cap"]), str(info["citation"])
    return None


def _match_category_rate(desc_lower: str, item_category: str) -> tuple[float, str] | None:
    is_med_or_supply = bool(
        re.search(
            r"\b(medication|medications|medicine|medicines|pharmacy|drug|drugs|antiplatelet|antiplatelets|injection|tablet|fluid|fluids)\b",
            desc_lower,
        )
    )
    for kw, (rate, citation) in FAIR_CATEGORY_RATES.items():
        if kw == "icu":
            if item_category == "ICU Bed" or (
                re.search(r"\bicu\b", desc_lower)
                and not is_med_or_supply
                and re.search(r"\b(bed|stay|ward|room|charge|charges)\b", desc_lower)
            ):
                return float(rate), citation
            continue
        if re.search(rf"\b{re.escape(kw)}s?\b", desc_lower):
            return float(rate), citation
    return None


async def _optional_gemini_narrative(
    hospital: str,
    procedure: str,
    total_billed: float,
    total_overcharge: float,
    rejection_risk: int,
) -> tuple[str, str] | None:
    api_key = get_gemini_key()
    if not api_key:
        return None
    prompt = (
        "You are ClaimShield, an Indian healthcare billing assistant. "
        "Write a calm 2-sentence summary in plain English and 2-sentence summary in natural Hindi (Devanagari) "
        "explaining this hospital bill audit without legal acronyms. Return ONLY JSON with keys 'en' and 'hi'.\n"
        f"Hospital: {hospital}\nProcedure: {procedure}\nTotal Billed: Rs {total_billed:,.0f}\n"
        f"Potential Savings: Rs {total_overcharge:,.0f}\nApproval Chance: {100 - rejection_risk}%"
    )
    payload = {"contents": [{"role": "user", "parts": [{"text": prompt}]}]}
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            for model in GEMINI_MODELS:
                endpoint, headers = gemini_target(api_key, model)
                resp = await client.post(endpoint, headers=headers, json=payload)
                if resp.status_code == 200:
                    raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    raw = raw.strip().removeprefix("```json").removesuffix("```").strip()
                    parsed = json.loads(raw)
                    if parsed.get("en") and parsed.get("hi"):
                        return str(parsed["en"]), str(parsed["hi"])
    except Exception:
        return None
    return None


async def run_clinical_financial_audit(
    hospital_name: str,
    patient_alias: str,
    admission_days: int,
    benchmark_key: str,
    present_doc_ids: list[str],
    raw_items: list[BillLineItem],
    scheme: SchemeType,
    policy_room_limit: float,
) -> dict[str, Any]:
    """Audit every line item against IRDAI, NPPA, PM-JAY/CGHS rules & STG checklists."""
    pkg = PACKAGE_BENCHMARKS.get(benchmark_key, PACKAGE_BENCHMARKS["cardiac_ptca"])

    seen_keys: set[tuple[str, str, float]] = set()
    audited_items: list[AuditedLineItem] = []
    proportionate_warning: str | None = None
    proportionate_warning_hi: str | None = None

    for item in raw_items:
        desc_low = item.description.lower()
        dedup_key = (item.date.strip(), desc_low.strip(), round(item.billed_amount, 2))

        # 1. Exact duplicate line check
        if dedup_key in seen_keys:
            audited_items.append(
                AuditedLineItem(
                    id=item.id,
                    date=item.date,
                    category=item.category,
                    description=item.description,
                    quantity=item.quantity,
                    status="DUPLICATE",
                    billed_amount=item.billed_amount,
                    fair_amount=0.0,
                    overcharge_amount=item.billed_amount,
                    rule_citation="Duplicate Billing Audit — Same Service, Date & Amount",
                    explanation="This exact item was billed twice on the same date.",
                    explanation_hi="यह एक ही सेवा एक ही तारीख को दो बार बिल में जोड़ी गई है।",
                )
            )
            continue
        seen_keys.add(dedup_key)

        # 2. NPPA Statutory Price Cap Check
        nppa_match = _match_nppa_cap(desc_low)
        if nppa_match:
            cap, citation = nppa_match
            if item.billed_amount > cap:
                audited_items.append(
                    AuditedLineItem(
                        id=item.id,
                        date=item.date,
                        category=item.category,
                        description=item.description,
                        quantity=item.quantity,
                        status="CAP_BREACH",
                        billed_amount=item.billed_amount,
                        fair_amount=cap,
                        overcharge_amount=round(item.billed_amount - cap, 2),
                        rule_citation=citation,
                        explanation=f"Government price limit for this item is ₹{cap:,.0f}.",
                        explanation_hi=f"इस वस्तु की सरकारी अधिकतम कीमत ₹{cap:,.0f} तय है।",
                    )
                )
                continue

        # 3. IRDAI List-I Non-Payable / Bundled Consumables Check
        irdai_citation = _match_irdai_non_payable(desc_low)
        if irdai_citation:
            audited_items.append(
                AuditedLineItem(
                    id=item.id,
                    date=item.date,
                    category=item.category,
                    description=item.description,
                    quantity=item.quantity,
                    status="IRDAI_NON_PAYABLE",
                    billed_amount=item.billed_amount,
                    fair_amount=0.0,
                    overcharge_amount=item.billed_amount,
                    rule_citation=irdai_citation,
                    explanation="Basic supplies and admin fees are not separately billable.",
                    explanation_hi="दस्ताने, मास्क और एडमिन जैसे सामान्य शुल्क अलग से नहीं जोड़े जा सकते।",
                )
            )
            continue

        # 4. Room Rent Cap & Proportionate Deduction Trap (scheme-aware)
        if item.category == "Room & Nursing" and "icu" not in desc_low:
            qty = max(1, item.quantity)
            per_day = item.billed_amount / qty
            if scheme == "PM_JAY":
                audited_items.append(
                    AuditedLineItem(
                        id=item.id,
                        date=item.date,
                        category=item.category,
                        description=item.description,
                        quantity=item.quantity,
                        status="IRDAI_NON_PAYABLE",
                        billed_amount=item.billed_amount,
                        fair_amount=0.0,
                        overcharge_amount=item.billed_amount,
                        rule_citation="PM-JAY HBP 2.2 — Room & Nursing Included in Cashless Package",
                        explanation="Room and nursing charges are included in Ayushman Bharat cashless packages and cannot be billed separately.",
                        explanation_hi="आयुष्मान भारत पैकेज में कमरे और नर्सिंग का खर्च शामिल होता है, इसे अलग से नहीं वसूला जा सकता।",
                    )
                )
                continue
            effective_limit = min(policy_room_limit, 3000.0) if scheme == "CGHS" else policy_room_limit
            if per_day > effective_limit:
                fair_room_total = effective_limit * qty
                ratio_pct = round(((per_day - effective_limit) / per_day) * 100)
                if scheme == "CGHS":
                    explanation_msg = f"Exceeds the ₹{effective_limit:,.0f}/day CGHS ward limit."
                    explanation_hi_msg = f"कमरे का किराया ₹{effective_limit:,.0f}/दिन की CGHS वार्ड सीमा से अधिक है।"
                    citation_msg = f"CGHS Ward Entitlement Ceiling (₹{effective_limit:,.0f}/day)"
                else:
                    proportionate_warning = (
                        f"Room rate (₹{per_day:,.0f}/day) exceeds your ₹{effective_limit:,.0f}/day policy limit. "
                        f"Insurers can cut other linked charges by ~{ratio_pct}% because of this."
                    )
                    proportionate_warning_hi = (
                        f"कमरे का किराया (₹{per_day:,.0f}/दिन) आपकी ₹{effective_limit:,.0f}/दिन की पॉलिसी सीमा से अधिक है। "
                        f"इस वजह से बीमा कंपनी जुड़े हुए अन्य शुल्कों में ~{ratio_pct}% की कटौती कर सकती है।"
                    )
                    explanation_msg = proportionate_warning
                    explanation_hi_msg = proportionate_warning_hi
                    citation_msg = f"Policy Room Eligibility Cap (₹{effective_limit:,.0f}/day) — Proportionate Deduction Risk"
                audited_items.append(
                    AuditedLineItem(
                        id=item.id,
                        date=item.date,
                        category=item.category,
                        description=item.description,
                        quantity=item.quantity,
                        status="OVERCHARGED",
                        billed_amount=item.billed_amount,
                        fair_amount=fair_room_total,
                        overcharge_amount=round(item.billed_amount - fair_room_total, 2),
                        rule_citation=citation_msg,
                        explanation=explanation_msg,
                        explanation_hi=explanation_hi_msg,
                    )
                )
                continue

        # 5. Category Benchmark Check (Cath Lab, Surgeon, ICU, SDP, OT, Anesthesia)
        cat_match = _match_category_rate(desc_low, item.category)
        if cat_match:
            unit_cap, citation = cat_match
            qty = item.quantity if "icu" in desc_low else 1
            scheme_multiplier = 0.55 if scheme == "PM_JAY" else (0.72 if scheme == "CGHS" else 1.0)
            fair_cap = round(unit_cap * qty * scheme_multiplier, 2)
            if item.billed_amount > fair_cap * 1.12:
                if scheme == "PM_JAY":
                    expl = f"Ayushman Bharat package rate is around ₹{fair_cap:,.0f}."
                    expl_hi = f"आयुष्मान भारत पैकेज दर लगभग ₹{fair_cap:,.0f} है।"
                elif scheme == "CGHS":
                    expl = f"CGHS scheduled rate is around ₹{fair_cap:,.0f}."
                    expl_hi = f"CGHS निर्धारित दर लगभग ₹{fair_cap:,.0f} है।"
                else:
                    expl = f"Typically costs around ₹{fair_cap:,.0f} under standard rates."
                    expl_hi = f"सामान्य मानक दरों के अनुसार इसकी कीमत लगभग ₹{fair_cap:,.0f} होती है।"
                audited_items.append(
                    AuditedLineItem(
                        id=item.id,
                        date=item.date,
                        category=item.category,
                        description=item.description,
                        quantity=item.quantity,
                        status="OVERCHARGED",
                        billed_amount=item.billed_amount,
                        fair_amount=fair_cap,
                        overcharge_amount=round(item.billed_amount - fair_cap, 2),
                        rule_citation=f"{citation} ({scheme.replace('_', ' ')})",
                        explanation=expl,
                        explanation_hi=expl_hi,
                    )
                )
                continue

        # 6. Scheme-Specific Pharmacy & Diagnostics Rules
        if scheme == "PM_JAY" and (
            (item.category == "Pharmacy" and item.billed_amount > 2000)
            or (item.category == "Diagnostics" and item.billed_amount > 2500)
        ):
            audited_items.append(
                AuditedLineItem(
                    id=item.id,
                    date=item.date,
                    category=item.category,
                    description=item.description,
                    quantity=item.quantity,
                    status="OVERCHARGED",
                    billed_amount=item.billed_amount,
                    fair_amount=0.0,
                    overcharge_amount=item.billed_amount,
                    rule_citation="PM-JAY HBP 2.2 — All-Inclusive Package (Drugs & Diagnostics Bundled)",
                    explanation="Routine inpatient medicines and tests are included in the Ayushman Bharat package.",
                    explanation_hi="भर्ती के दौरान सामान्य दवाएं और जांच आयुष्मान भारत पैकेज में शामिल होती हैं।",
                )
            )
            continue

        if scheme == "CGHS":
            if item.category == "Diagnostics" and item.billed_amount > 4000:
                fair_diag = round(item.billed_amount * 0.65, 2)
                audited_items.append(
                    AuditedLineItem(
                        id=item.id,
                        date=item.date,
                        category=item.category,
                        description=item.description,
                        quantity=item.quantity,
                        status="OVERCHARGED",
                        billed_amount=item.billed_amount,
                        fair_amount=fair_diag,
                        overcharge_amount=round(item.billed_amount - fair_diag, 2),
                        rule_citation="CGHS Diagnostic Tariff Benchmark",
                        explanation=f"CGHS diagnostic lab tariff is around ₹{fair_diag:,.0f}.",
                        explanation_hi=f"CGHS लैब जांच दर लगभग ₹{fair_diag:,.0f} है।",
                    )
                )
                continue
            if item.category == "Pharmacy" and item.billed_amount > 10000:
                fair_med = round(item.billed_amount * 0.75, 2)
                audited_items.append(
                    AuditedLineItem(
                        id=item.id,
                        date=item.date,
                        category=item.category,
                        description=item.description,
                        quantity=item.quantity,
                        status="OVERCHARGED",
                        billed_amount=item.billed_amount,
                        fair_amount=fair_med,
                        overcharge_amount=round(item.billed_amount - fair_med, 2),
                        rule_citation="CGHS Formulary / Generic Drug Benchmark",
                        explanation=f"CGHS generic medicine benchmark is around ₹{fair_med:,.0f}.",
                        explanation_hi=f"CGHS जेनेरिक दवा मानक कीमत लगभग ₹{fair_med:,.0f} है।",
                    )
                )
                continue

        # Otherwise fair
        audited_items.append(
            AuditedLineItem(
                id=item.id,
                date=item.date,
                category=item.category,
                description=item.description,
                quantity=item.quantity,
                status="FAIR",
                billed_amount=item.billed_amount,
                fair_amount=item.billed_amount,
                overcharge_amount=0.0,
                rule_citation="Within Standardized Benchmark",
                explanation="Within normal range.",
                explanation_hi="सामान्य मानक दर के भीतर है।",
            )
        )

    total_billed = round(sum(i.billed_amount for i in audited_items), 2)
    total_fair = round(sum(i.fair_amount for i in audited_items), 2)
    total_overcharge = round(sum(i.overcharge_amount for i in audited_items), 2)
    savings_percent = round((total_overcharge / total_billed) * 100, 1) if total_billed > 0 else 0.0

    # STG Mandatory Document Checklist & Rejection Risk Calculation
    stg_checks: list[StgDocumentCheck] = []
    missing_risk = 0
    for doc in pkg["stg_checklist"]:
        is_present = doc["id"] in present_doc_ids
        if not is_present:
            missing_risk += int(doc["risk_impact"])
        stg_checks.append(
            StgDocumentCheck(
                id=doc["id"],
                document_name=doc["document_name"],
                document_name_hi=doc.get("document_name_hi"),
                required_by=doc["required_by"],
                present=is_present,
                risk_impact=int(doc["risk_impact"]),
                reason=doc["reason"],
                reason_hi=doc.get("reason_hi"),
            )
        )

    billing_risk = min(28, int((savings_percent / 100.0) * 55))
    room_trap_risk = 12 if proportionate_warning else 0
    initial_rejection_risk = min(96, max(12, missing_risk + billing_risk + room_trap_risk))
    optimized_rejection_risk = max(6, min(14, 8 + (4 if proportionate_warning else 0)))

    flagged_count = sum(1 for i in audited_items if i.status != "FAIR")
    scheme_name_en = (
        "Ayushman Bharat"
        if scheme == "PM_JAY"
        else ("Government (CGHS)" if scheme == "CGHS" else "Private health insurance")
    )
    scheme_name_hi = (
        "आयुष्मान भारत"
        if scheme == "PM_JAY"
        else ("सरकारी CGHS" if scheme == "CGHS" else "प्राइवेट स्वास्थ्य बीमा")
    )
    summary_en = (
        f"Checked under {scheme_name_en}: out of ₹{total_billed:,.0f} billed across {len(audited_items)} items, "
        f"{flagged_count} charges totaling ₹{total_overcharge:,.0f} ({savings_percent}%) appear overpriced, billed twice, "
        f"or already covered in package rates. Attaching the missing medical papers below improves your claim approval chance "
        f"from {100 - initial_rejection_risk}% to {100 - optimized_rejection_risk}%."
    )
    summary_hi = (
        f"{scheme_name_hi} नियमों के तहत ₹{total_billed:,.0f} के बिल की जांच में {flagged_count} मदों में "
        f"₹{total_overcharge:,.0f} ({savings_percent}%) अतिरिक्त, दोहरा या अमान्य शुल्क मिला है। नीचे दिए गए छूटे कागजात जोड़ने से "
        f"क्लेम पास होने की संभावना {100 - initial_rejection_risk}% से बढ़कर {100 - optimized_rejection_risk}% हो जाती है।"
    )

    gemini_override = await _optional_gemini_narrative(
        hospital_name, pkg["procedure_name"], total_billed, total_overcharge, initial_rejection_risk
    )
    if gemini_override:
        summary_en, summary_hi = gemini_override

    return {
        "procedure_name": pkg["procedure_name"],
        "procedure_name_hi": pkg.get("procedure_name_hi"),
        "icd10_code": pkg["icd10_code"],
        "pmjay_code": pkg["pmjay_code"],
        "total_billed": total_billed,
        "total_fair": total_fair,
        "total_overcharge": total_overcharge,
        "savings_percent": savings_percent,
        "initial_rejection_risk": initial_rejection_risk,
        "optimized_rejection_risk": optimized_rejection_risk,
        "proportionate_deduction_warning": proportionate_warning,
        "proportionate_deduction_warning_hi": proportionate_warning_hi,
        "summary_en": summary_en,
        "summary_hi": summary_hi,
        "line_items": audited_items,
        "stg_checks": stg_checks,
    }
