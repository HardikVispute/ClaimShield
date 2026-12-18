import os
from pathlib import Path

import httpx
from dotenv import load_dotenv

from schemas import AuditReport, BillChatResponse, ChatMessage, UserProfile
from services.cache import cache_get, cache_set, make_cache_key

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"

GEMINI_MODELS = (
    "gemini-3.5-flash-lite",
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
    "gemini-3-flash-preview",
)


def get_gemini_key() -> str:
    """Load GEMINI_API_KEY from backend/.env if present, supporting hot-reload."""
    if ENV_PATH.exists():
        load_dotenv(ENV_PATH, override=True)
    return os.getenv("GEMINI_API_KEY", "").strip()


def gemini_target(api_key: str, model: str) -> tuple[str, dict[str, str]]:
    """Return (endpoint_url, headers) for Gemini Generative Language API."""
    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": api_key,
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    return url, headers


def _format_bill_context(report: AuditReport) -> str:
    scheme_label = (
        "Ayushman Bharat (PM-JAY)"
        if report.scheme == "PM_JAY"
        else ("Government (CGHS)" if report.scheme == "CGHS" else "Private Health Insurance")
    )
    lines = [
        f"Hospital: {report.hospital_name}",
        f"Procedure: {report.procedure_name} (ICD-10: {report.icd10_code}, PM-JAY Code: {report.pmjay_code})",
        f"Active Coverage: {scheme_label}",
        f"Policy Daily Room Limit: Rs {report.policy_room_limit:,.0f}/day",
        f"Total Billed: Rs {report.total_billed:,.0f}",
        f"Fair Estimate: Rs {report.total_fair:,.0f}",
        f"Potential Overcharges / Savings: Rs {report.total_overcharge:,.0f} ({report.savings_percent}%)",
        f"Claim Approval Chance: {100 - report.initial_rejection_risk}% currently, up to {100 - report.optimized_rejection_risk}% with all required papers",
    ]
    if report.proportionate_deduction_warning:
        lines.append(f"Room Warning: {report.proportionate_deduction_warning}")

    lines.append("\nItemized Bill Lines:")
    for item in report.line_items:
        lines.append(
            f"- {item.description} | Status: {item.status} | Billed: Rs {item.billed_amount:,.0f} | "
            f"Fair: Rs {item.fair_amount:,.0f} | Savings: Rs {item.overcharge_amount:,.0f} | "
            f"Reason: {item.explanation} | Rule: {item.rule_citation or 'Standard'}"
        )

    lines.append("\nRequired Supporting Medical Papers:")
    for doc in report.stg_checks:
        state = "Ready/Attached" if doc.present else f"Missing (reduces rejection risk by {doc.risk_impact}%)"
        lines.append(f"- {doc.document_name}: {state} ({doc.reason})")

    return "\n".join(lines)


def _local_fallback_reply(report: AuditReport, question: str, lang: str) -> str:
    q = question.lower()
    flagged = [i for i in report.line_items if i.status != "FAIR"]
    missing = [d for d in report.stg_checks if not d.present]

    if lang == "hi":
        if any(w in q for w in ("कागज़", "कागज", "document", "paper", "रिपोर्ट", "जरूरी", "ज़्यादा")):
            if not missing:
                return "सभी मुख्य मेडिकल दस्तावेज़ तैयार हैं। अब आप औपचारिक पत्र के साथ क्लेम जमा कर सकते हैं।"
            top = sorted(missing, key=lambda d: d.risk_impact, reverse=True)[:3]
            names = ", ".join(f"{d.document_name} (+{d.risk_impact}%)" for d in top)
            return f"सबसे ज़रूरी छूटे हुए दस्तावेज़ ये हैं: {names}। इन्हें जोड़ने से आपका क्लेम पास होने की संभावना {100 - report.optimized_rejection_risk}% तक बढ़ सकती है।"
        if any(w in q for w in ("डेस्क", "बात", "बोल", "message", "talk", "hospital")):
            return f"{report.hospital_name} के बिलिंग डेस्क को बताएं कि ₹{report.total_billed:,.0f} के बिल में {len(flagged)} मदों में ₹{report.total_overcharge:,.0f} अतिरिक्त या अमान्य शुल्क है, और अंतिम भुगतान से पहले संशोधित बिल जारी करने का अनुरोध करें।"
        if not flagged:
            return f"इस बिल के सभी ₹{report.total_billed:,.0f} शुल्क सामान्य मानकों के भीतर हैं।"
        top_items = "; ".join(
            f"{i.description} (₹{i.overcharge_amount:,.0f} बचत)" for i in flagged[:3]
        )
        return f"इस बिल में मुख्य रूप से इन मदों पर कुल ₹{report.total_overcharge:,.0f} की बचत संभव है: {top_items}।"

    if any(w in q for w in ("paper", "document", "missing", "attach", "approve", "chance")):
        if not missing:
            return "All required supporting medical records are marked ready. You can print the formal letter and submit the claim."
        top = sorted(missing, key=lambda d: d.risk_impact, reverse=True)[:3]
        details = ", ".join(f"{d.document_name} (+{d.risk_impact}%)" for d in top)
        return f"The highest-impact missing records are: {details}. Collecting these raises your approval chance toward {100 - report.optimized_rejection_risk}%."

    if any(w in q for w in ("talk", "desk", "say", "negotiate", "dispute", "counter")):
        return (
            f"Politely ask {report.hospital_name}'s billing desk for an itemized revision before paying: "
            f"highlight the ₹{report.total_overcharge:,.0f} difference across {len(flagged)} flagged charges and attach the Formal Dispute Letter from the top button."
        )

    if not flagged:
        return f"All {len(report.line_items)} charges totaling ₹{report.total_billed:,.0f} fall within fair benchmarks for your selected coverage."

    top_items = "; ".join(
        f"{i.description} (billed ₹{i.billed_amount:,.0f} vs fair ₹{i.fair_amount:,.0f})"
        for i in flagged[:3]
    )
    return (
        f"{len(flagged)} items were flagged for ₹{report.total_overcharge:,.0f} in potential savings, led by: {top_items}. "
        f"You can click 'Rule details' under any item or open the Formal Dispute Letter for full citations."
    )


async def answer_bill_question(
    report: AuditReport,
    question: str,
    history: list[ChatMessage],
    lang: str,
    user: UserProfile | None = None,
) -> BillChatResponse:
    """Answer user questions grounded strictly in the audited hospital bill using Gemini."""
    # Check two-layer cache for single-turn or repeated questions on the same bill
    cache_key = None
    if len(history) <= 2:
        cache_key = make_cache_key(
            "chat",
            report.audit_id,
            report.scheme,
            lang,
            question.strip().lower(),
        )
        cached = cache_get(cache_key)
        if cached:
            return BillChatResponse(
                reply=cached["reply"],
                powered_by=cached["powered_by"],
                from_cache=True,
            )

    api_key = get_gemini_key()
    if not api_key:
        return BillChatResponse(
            reply=_local_fallback_reply(report, question, lang),
            powered_by="local_fallback",
        )

    bill_context = _format_bill_context(report)
    profile_context = ""
    if user:
        med = user.medical_profile
        profile_parts = [f"Patient Name: {user.name}"]
        if user.insurer_name:
            profile_parts.append(f"Insurer: {user.insurer_name}")
        if med.age:
            profile_parts.append(f"Age: {med.age}")
        if med.chronic_conditions:
            profile_parts.append(f"Saved Conditions: {', '.join(med.chronic_conditions)}")
        if med.allergies:
            profile_parts.append(f"Saved Allergies: {', '.join(med.allergies)}")
        if med.sum_insured:
            profile_parts.append(f"Sum Insured: Rs {med.sum_insured:,.0f}")
        profile_context = "\nPatient Profile: " + " | ".join(profile_parts)

    language_instruction = (
        "Reply in clear, natural Hindi (Devanagari script) unless the user clearly writes in English."
        if lang == "hi"
        else "Reply in calm, plain English (no legal jargon unless the user asks for rule details)."
    )

    system_instruction = (
        "You are ClaimShield's helpful hospital bill assistant for Indian patients and families. "
        "You have the complete audited hospital bill below. Answer the user's question accurately using ONLY "
        "the numbers, items, and documents present in this audited bill. Never invent amounts or medical facts. "
        "Keep answers concise (2 to 5 sentences or short bullets) and practical. "
        "Write clean plain text without markdown asterisks (**). "
        f"{language_instruction}\n\n"
        f"=== AUDITED HOSPITAL BILL DATA ===\n{bill_context}{profile_context}"
    )

    contents: list[dict] = []
    for msg in history[-8:]:
        gemini_role = "model" if msg.role == "assistant" else "user"
        contents.append({"role": gemini_role, "parts": [{"text": msg.content}]})
    contents.append({"role": "user", "parts": [{"text": question}]})

    payload = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 450},
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        for model in GEMINI_MODELS:
            url, headers = gemini_target(api_key, model)
            try:
                resp = await client.post(url, headers=headers, json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    candidates = data.get("candidates") or []
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts") or []
                        text = "".join(
                            p.get("text", "") for p in parts if not p.get("thought")
                        ).strip()
                        if text:
                            if cache_key:
                                cache_set(
                                    cache_key,
                                    "chat",
                                    {"reply": text, "powered_by": "gemini"},
                                    ttl_seconds=21600,
                                )
                            return BillChatResponse(reply=text, powered_by="gemini")
            except Exception:
                continue

    return BillChatResponse(
        reply=_local_fallback_reply(report, question, lang),
        powered_by="local_fallback",
    )
