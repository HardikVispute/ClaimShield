import httpx

from schemas import AiMessageItem, UserProfile
from services.chat_assistant import GEMINI_MODELS, gemini_target, get_gemini_key
from services.database import list_user_audits, list_user_documents


def _build_kavach_user_context(user: UserProfile) -> str:
    med = user.medical_profile
    lines = [
        f"User Name: {user.name}",
        f"Active Coverage: {user.default_scheme} | Insurer: {user.insurer_name or 'Not set'} | Daily Room Cap: Rs {user.default_room_limit:,.0f}",
        f"City: {med.city or 'Not set'} | Age: {med.age or 'Not set'} | Gender: {med.gender or 'Not set'} | Blood Group: {med.blood_group or 'Not set'}",
    ]
    if med.blood_pressure or med.blood_sugar_fasting:
        lines.append(
            f"Vitals: BP {med.blood_pressure or '-'} | Fasting Sugar {med.blood_sugar_fasting or '-'}"
        )
    if med.chronic_conditions:
        lines.append(f"Chronic Conditions: {', '.join(med.chronic_conditions)}")
    if med.allergies:
        lines.append(f"Allergies: {', '.join(med.allergies)}")
    if med.current_medications:
        lines.append(f"Current Medications: {', '.join(med.current_medications)}")
    if med.family_history:
        lines.append(f"Family History: {', '.join(med.family_history)}")
    if med.primary_doctor_name:
        lines.append(f"Primary Doctor: {med.primary_doctor_name}")
    if med.policy_number:
        lines.append(f"Policy Number: {med.policy_number} | TPA: {med.tpa_name or '-'}")

    audits = list_user_audits(user.id, limit=5)
    if audits:
        lines.append("\nSaved Hospital Bill Audits:")
        for a in audits:
            lines.append(
                f"- {a.hospital_name} ({a.procedure_name}): Billed Rs {a.total_billed:,.0f}, "
                f"Fair Rs {a.total_fair:,.0f}, Overcharges Rs {a.total_overcharge:,.0f} ({a.savings_percent}%), "
                f"Scheme: {a.scheme}"
            )

    docs = list_user_documents(user.id)[:8]
    if docs:
        lines.append("\nSaved Medical Vault Documents:")
        for d in docs:
            lines.append(f"- {d.title} ({d.category}, {d.doc_date or 'undated'})")

    return "\n".join(lines)


def _fallback_kavach_reply(user: UserProfile, message: str, lang: str) -> str:
    med = user.medical_profile
    if lang == "hi":
        parts = [
            f"नमस्ते {user.name.split()[0]}, मैं कवच AI हूँ। अभी मैं आपकी सहेजी गई जानकारी के आधार पर मदद कर सकता हूँ।"
        ]
        if med.allergies:
            parts.append(f"महत्वपूर्ण एलर्जी नोट: {', '.join(med.allergies)}।")
        parts.append(
            "यदि आपका सवाल अस्पताल बिल, दवा, बीमा क्लेम या आपातकालीन जांच से जुड़ा है तो आप बिल ऑडिट या अस्पताल खोज पेज का भी उपयोग कर सकते हैं।"
        )
        return " ".join(parts)

    parts = [
        f"Hi {user.name.split()[0]}, I'm Kavach AI. I currently have your ClaimShield profile ({user.default_scheme}, room limit Rs {user.default_room_limit:,.0f}/day) loaded."
    ]
    if med.allergies:
        parts.append(f"Remember to flag your saved allergies ({', '.join(med.allergies)}) to your doctor.")
    parts.append(
        "Please try asking again in a moment for a full AI response on your hospital bill, insurance rights, or medical documents."
    )
    return " ".join(parts)


async def ask_kavach_ai(
    user: UserProfile,
    history: list[AiMessageItem],
    message: str,
    lang: str,
) -> tuple[str, str]:
    """Generate a personalized Kavach AI reply grounded in the user's saved medical vault & bills."""
    api_key = get_gemini_key()
    if not api_key:
        return _fallback_kavach_reply(user, message, lang), "local_fallback"

    ctx = _build_kavach_user_context(user)
    lang_rule = (
        "Reply in natural, clear Hindi (Devanagari script) unless the user asks in English."
        if lang == "hi"
        else "Reply in clear, empathetic, practical plain English."
    )

    system_instruction = (
        "You are Kavach AI, the personal healthcare, hospital billing, and insurance-rights companion inside ClaimShield India. "
        "You know the user's saved Medical Profile, audited hospital bills, and uploaded vault documents listed below. "
        "Help the user understand hospital bills, NPPA caps, IRDAI non-payables, PM-JAY / CGHS coverage, symptoms triage (without formally diagnosing), "
        "questions to ask doctors, and how to organize claim documents. Always remind users to call 108/112 in severe emergencies. "
        "Keep responses well-structured, concise, and free of markdown asterisks (**). "
        f"{lang_rule}\n\n"
        f"=== USER MEDICAL PROFILE & CLAIMSHIELD VAULT ===\n{ctx}"
    )

    contents: list[dict] = []
    for m in history[-10:]:
        contents.append(
            {
                "role": "model" if m.role == "assistant" else "user",
                "parts": [{"text": m.content}],
            }
        )
    contents.append({"role": "user", "parts": [{"text": message}]})

    payload = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 650},
    }

    async with httpx.AsyncClient(timeout=22.0) as client:
        for model in GEMINI_MODELS:
            url, headers = gemini_target(api_key, model)
            try:
                resp = await client.post(url, headers=headers, json=payload)
                if resp.status_code == 200:
                    candidates = resp.json().get("candidates") or []
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts") or []
                        text = "".join(
                            p.get("text", "") for p in parts if not p.get("thought")
                        ).strip()
                        if text:
                            return text, "gemini"
            except Exception:
                continue

    return _fallback_kavach_reply(user, message, lang), "local_fallback"
