from typing import Optional

from fpdf import FPDF

from schemas import AuditReport, UserProfile


def _pdf_safe(text: object) -> str:
    """Convert Unicode/INR punctuation cleanly to Latin-1 safe text for built-in PDF fonts."""
    if text is None:
        return ""
    s = str(text)
    replacements = {
        "₹": "Rs. ",
        "—": " - ",
        "–": "-",
        "’": "'",
        "‘": "'",
        "“": '"',
        "”": '"',
        "•": "-",
        "→": "->",
        "·": " | ",
        "\u00a0": " ",
    }
    for src, dst in replacements.items():
        s = s.replace(src, dst)
    return s.encode("latin-1", "ignore").decode("latin-1").strip()


def _inr(val: float) -> str:
    return f"Rs. {round(val):,}"


def _scheme_display(scheme: str) -> str:
    if scheme == "PM_JAY":
        return "Ayushman Bharat (PM-JAY)"
    if scheme == "CGHS":
        return "Government Health Scheme (CGHS)"
    return "Private Health Insurance (TPA)"


def _status_display(status: str) -> str:
    return {
        "CAP_BREACH": "NPPA CAP BREACH",
        "IRDAI_NON_PAYABLE": "IRDAI NON-PAYABLE",
        "DUPLICATE": "DUPLICATE CHARGE",
        "OVERCHARGED": "OVERPRICED",
        "FAIR": "FAIR BENCHMARK",
    }.get(status, status)


class OfficialReportPDF(FPDF):
    def __init__(self, ref_id: str, doc_title: str) -> None:
        super().__init__(orientation="P", unit="mm", format="A4")
        self.ref_id = _pdf_safe(ref_id)
        self.doc_title = _pdf_safe(doc_title)
        self.set_auto_page_break(auto=True, margin=18)
        self.alias_nb_pages()

    def header(self) -> None:
        # Official ClaimShield letterhead band
        self.set_fill_color(24, 24, 27)
        self.rect(0, 0, 210, 26, style="F")

        # Warm amber badge square
        self.set_fill_color(253, 230, 138)
        self.rect(12, 6, 13, 13, style="F")
        self.set_xy(12, 7.5)
        self.set_font("Helvetica", "B", 11)
        self.set_text_color(24, 24, 27)
        self.cell(13, 10, "CS", align="C")

        # Brand & document subtitle
        self.set_xy(29, 5.5)
        self.set_font("Helvetica", "B", 15)
        self.set_text_color(255, 255, 255)
        self.cell(110, 7, "CLAIMSHIELD")

        self.set_xy(29, 13)
        self.set_font("Helvetica", "", 8)
        self.set_text_color(212, 212, 216)
        self.cell(120, 5, self.doc_title)

        # Official Ref Tag on top right
        self.set_xy(145, 6.5)
        self.set_font("Helvetica", "B", 8)
        self.set_text_color(253, 230, 138)
        self.cell(53, 5, "OFFICIAL VERIFIED REPORT", align="R")

        self.set_xy(145, 12.5)
        self.set_font("Helvetica", "", 8)
        self.set_text_color(228, 228, 231)
        self.cell(53, 5, f"Ref: {self.ref_id}", align="R")

        # Crisp bottom accent stripe
        self.set_fill_color(253, 230, 138)
        self.rect(0, 26, 210, 1.5, style="F")
        self.set_y(32)

    def footer(self) -> None:
        self.set_y(-13)
        self.set_draw_color(212, 212, 216)
        self.line(12, self.get_y(), 198, self.get_y())
        self.set_y(-11.5)
        self.set_font("Helvetica", "", 7.5)
        self.set_text_color(113, 113, 122)
        self.cell(
            125,
            5,
            f"Generated & Verified by ClaimShield  |  Ref: {self.ref_id}  |  Regulatory Patient Audit Copy",
        )
        self.cell(61, 5, f"Page {self.page_no()} of {{nb}}", align="R")


def _section_heading(pdf: FPDF, title: str) -> None:
    pdf.ln(3)
    pdf.set_fill_color(244, 244, 245)
    pdf.set_draw_color(24, 24, 27)
    pdf.set_font("Helvetica", "B", 9.5)
    pdf.set_text_color(24, 24, 27)
    pdf.cell(186, 7, f"  {_pdf_safe(title)}", border=1, fill=True, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1.5)


def build_official_audit_pdf(
    report: AuditReport,
    attached_doc_ids: list[str],
    user: Optional[UserProfile] = None,
    mode: str = "report",
) -> bytes:
    """Render an official hospital-format audit report & formal dispute letter PDF."""
    doc_subtitle = (
        "OFFICIAL BILLING DISPUTE & INSURANCE CLAIM APPEAL LETTER"
        if mode == "letter"
        else "OFFICIAL HOSPITAL BILL AUDIT & STATUTORY VERIFICATION REPORT"
    )
    pdf = OfficialReportPDF(report.audit_id, doc_subtitle)
    pdf.add_page()

    # 1. Official Hospital & Patient Particulars Table
    _section_heading(pdf, "1. HOSPITAL & PATIENT PARTICULARS")
    med = user.medical_profile if user else None
    patient_name = user.name if user else report.patient_alias
    policy_str = (med.policy_number if med and med.policy_number else "Not specified")
    insurer_str = (user.insurer_name if user and user.insurer_name else _scheme_display(report.scheme))
    blood_str = (med.blood_group if med and med.blood_group else "-")
    age_str = (f"{med.age} yrs" if med and med.age else "-")

    rows_meta = [
        ("Hospital Name", report.hospital_name, "Audit Date (IST)", report.audited_at_ist),
        ("Patient Name", patient_name, "Age / Blood Group", f"{age_str} / {blood_str}"),
        ("Procedure / Care", report.procedure_name, "Admission Duration", f"{report.admission_days} Day(s)"),
        ("Coding Reference", f"ICD-10: {report.icd10_code} | PM-JAY: {report.pmjay_code}", "Coverage Basis", _scheme_display(report.scheme)),
        ("Insurer / TPA", insurer_str, "Policy Number", policy_str),
        ("Daily Room Cap", _inr(report.policy_room_limit) + " / day", "Document Tag", "ClaimShield Verified"),
    ]
    pdf.set_draw_color(212, 212, 216)
    for k1, v1, k2, v2 in rows_meta:
        pdf.set_font("Helvetica", "B", 7.8)
        pdf.set_text_color(82, 82, 91)
        pdf.cell(31, 6.2, _pdf_safe(k1), border=1)
        pdf.set_font("Helvetica", "", 7.8)
        pdf.set_text_color(24, 24, 27)
        pdf.cell(62, 6.2, _pdf_safe(v1)[:42], border=1)
        pdf.set_font("Helvetica", "B", 7.8)
        pdf.set_text_color(82, 82, 91)
        pdf.cell(31, 6.2, _pdf_safe(k2), border=1)
        pdf.set_font("Helvetica", "", 7.8)
        pdf.set_text_color(24, 24, 27)
        pdf.cell(62, 6.2, _pdf_safe(v2)[:38], border=1, new_x="LMARGIN", new_y="NEXT")

    # 2. Financial Summary Strip
    _section_heading(pdf, "2. FINANCIAL AUDIT SUMMARY")
    attached_set = set(attached_doc_ids)
    added_reduction = sum(
        d.risk_impact for d in report.stg_checks if not d.present and d.id in attached_set
    )
    removed_penalty = sum(
        d.risk_impact for d in report.stg_checks if d.present and d.id not in attached_set
    )
    rej_risk = max(
        report.optimized_rejection_risk,
        min(96, report.initial_rejection_risk - added_reduction + removed_penalty),
    )
    approval_pct = max(5, min(95, 100 - rej_risk))

    kpi_cells = [
        ("TOTAL HOSPITAL BILLED", _inr(report.total_billed), (244, 244, 245), (24, 24, 27)),
        ("FAIR BENCHMARK", _inr(report.total_fair), (244, 244, 245), (24, 24, 27)),
        ("DISPUTED OVERCHARGES", _inr(report.total_overcharge), (209, 250, 229), (6, 95, 70)),
        ("CLAIM READINESS", f"{approval_pct}% Est. Approval", (254, 243, 199), (120, 53, 15)),
    ]
    start_x = pdf.get_x()
    start_y = pdf.get_y()
    col_w = 46.5
    for idx, (label, val, fill_rgb, text_rgb) in enumerate(kpi_cells):
        cx = start_x + idx * col_w
        pdf.set_fill_color(*fill_rgb)
        pdf.set_draw_color(24, 24, 27)
        pdf.rect(cx, start_y, col_w, 16, style="DF")
        pdf.set_xy(cx + 2, start_y + 2.5)
        pdf.set_font("Helvetica", "B", 6.8)
        pdf.set_text_color(82, 82, 91)
        pdf.cell(col_w - 4, 4, label)
        pdf.set_xy(cx + 2, start_y + 7.5)
        pdf.set_font("Helvetica", "B", 11)
        pdf.set_text_color(*text_rgb)
        pdf.cell(col_w - 4, 6, val)
    pdf.set_y(start_y + 18)

    # Plain summary text
    pdf.set_font("Helvetica", "", 8.2)
    pdf.set_text_color(39, 39, 42)
    pdf.multi_cell(186, 4.5, _pdf_safe(report.summary_en))

    if report.proportionate_deduction_warning:
        pdf.ln(1.5)
        pdf.set_fill_color(255, 251, 235)
        pdf.set_draw_color(217, 119, 6)
        pdf.set_font("Helvetica", "B", 7.8)
        pdf.set_text_color(146, 64, 14)
        pdf.multi_cell(
            186,
            4.5,
            f"ROOM-RENT WARNING: {_pdf_safe(report.proportionate_deduction_warning)}",
            border=1,
            fill=True,
        )

    # 3. Itemized Billing Audit Statement
    _section_heading(pdf, "3. ITEMIZED BILLING AUDIT LEDGER")
    w_desc, w_stat, w_bill, w_fair, w_diff = 80, 34, 24, 24, 24

    pdf.set_fill_color(24, 24, 27)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 7.5)
    pdf.cell(w_desc, 7, "  Description & Regulatory Rule Basis", border=1, fill=True)
    pdf.cell(w_stat, 7, "Audit Status", border=1, align="C", fill=True)
    pdf.cell(w_bill, 7, "Billed", border=1, align="R", fill=True)
    pdf.cell(w_fair, 7, "Fair Est.", border=1, align="R", fill=True)
    pdf.cell(w_diff, 7, "Disputed", border=1, align="R", fill=True, new_x="LMARGIN", new_y="NEXT")

    for idx, item in enumerate(report.line_items):
        flagged = item.status != "FAIR"
        bg = (255, 245, 245) if flagged else ((250, 250, 250) if idx % 2 else (255, 255, 255))
        pdf.set_fill_color(*bg)
        pdf.set_draw_color(212, 212, 216)

        desc_line = _pdf_safe(item.description)[:48]
        rule_line = _pdf_safe(item.rule_citation or "Standard hospital benchmark")[:56]
        row_h = 10.5

        if pdf.get_y() + row_h > 272:
            pdf.add_page()

        y0 = pdf.get_y()
        x0 = pdf.get_x()
        pdf.rect(x0, y0, 186, row_h, style="DF")

        pdf.set_xy(x0 + 1.5, y0 + 1.2)
        pdf.set_font("Helvetica", "B", 7.6)
        pdf.set_text_color(24, 24, 27)
        pdf.cell(w_desc - 2, 4, desc_line)
        pdf.set_xy(x0 + 1.5, y0 + 5.2)
        pdf.set_font("Helvetica", "", 6.4)
        pdf.set_text_color(82, 82, 91)
        pdf.cell(w_desc - 2, 4, rule_line)

        pdf.set_xy(x0 + w_desc, y0 + 3.2)
        pdf.set_font("Helvetica", "B", 6.6)
        pdf.set_text_color(185, 28, 28) if flagged else pdf.set_text_color(82, 82, 91)
        pdf.cell(w_stat, 4, _status_display(item.status), align="C")

        pdf.set_font("Helvetica", "", 7.5)
        pdf.set_text_color(63, 63, 70)
        pdf.cell(w_bill, 4, _inr(item.billed_amount), align="R")
        pdf.set_font("Helvetica", "B", 7.5)
        pdf.set_text_color(24, 24, 27)
        pdf.cell(w_fair, 4, _inr(item.fair_amount), align="R")
        pdf.set_text_color(185, 28, 28) if flagged else pdf.set_text_color(113, 113, 122)
        pdf.cell(
            w_diff,
            4,
            f"-{_inr(item.overcharge_amount)}" if flagged else "Rs. 0",
            align="R",
        )
        pdf.set_y(y0 + row_h)

    # Grand Totals row
    pdf.set_fill_color(244, 244, 245)
    pdf.set_draw_color(24, 24, 27)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(24, 24, 27)
    pdf.cell(w_desc + w_stat, 7, "  TOTAL AUDIT SUMMARY", border=1, fill=True)
    pdf.cell(w_bill, 7, _inr(report.total_billed), border=1, align="R", fill=True)
    pdf.cell(w_fair, 7, _inr(report.total_fair), border=1, align="R", fill=True)
    pdf.set_text_color(6, 95, 70)
    pdf.cell(
        w_diff,
        7,
        f"-{_inr(report.total_overcharge)}",
        border=1,
        align="R",
        fill=True,
        new_x="LMARGIN",
        new_y="NEXT",
    )

    # 4. Supporting Medical Records Checklist
    _section_heading(pdf, "4. SUPPORTING MEDICAL RECORDS (STG CHECKLIST)")
    for doc in report.stg_checks:
        ready = doc.id in attached_set
        pdf.set_font("Helvetica", "B", 7.6)
        pdf.set_text_color(24, 24, 27)
        pdf.cell(124, 5.8, f"  {_pdf_safe(doc.document_name)[:68]}", border=1)
        pdf.set_font("Helvetica", "B", 7.2)
        if ready:
            pdf.set_text_color(6, 95, 70)
            pdf.cell(32, 5.8, "ATTACHED", border=1, align="C")
        else:
            pdf.set_text_color(180, 83, 9)
            pdf.cell(32, 5.8, "PENDING", border=1, align="C")
        pdf.set_text_color(82, 82, 91)
        pdf.cell(
            30,
            5.8,
            f"Impact: +{doc.risk_impact}%",
            border=1,
            align="C",
            new_x="LMARGIN",
            new_y="NEXT",
        )

    # 5. Formal Hospital Billing Dispute & Appeal Letter
    _section_heading(pdf, "5. FORMAL BILLING REVISION & CLAIM SUBMISSION LETTER")
    flagged_items = [i for i in report.line_items if i.status != "FAIR"]
    pdf.set_font("Helvetica", "", 8.2)
    pdf.set_text_color(39, 39, 42)
    letter_body = (
        f"To,\n"
        f"The Billing Superintendent / Medical Director / TPA Claims Desk,\n"
        f"{_pdf_safe(report.hospital_name)}\n\n"
        f"Subject: Request for Revised Itemized Bill & Statutory Compliance Review (Ref: {report.audit_id})\n\n"
        f"Respected Sir / Madam,\n\n"
        f"Upon reviewing the itemized hospital invoice totaling {_inr(report.total_billed)} for "
        f"{_pdf_safe(patient_name)} ({_pdf_safe(report.procedure_name)}), ClaimShield identified "
        f"{len(flagged_items)} charge(s) totaling {_inr(report.total_overcharge)} that exceed "
        f"applicable NPPA statutory price ceilings, include IRDAI List-I non-payable consumables, "
        f"represent duplicate entries, or exceed standard {_scheme_display(report.scheme)} benchmarks.\n\n"
        f"We kindly request you to issue a revised, compliant final invoice reflecting the fair "
        f"estimate of {_inr(report.total_fair)}, along with all supporting clinical documents and "
        f"implant/stent batch stickers where applicable, prior to final settlement.\n\n"
        f"Sincerely,\n\n"
        f"____________________________                    Date: {report.audited_at_ist.split(' ')[0]}\n"
        f"{_pdf_safe(patient_name)} (Patient / Authorized Representative)"
    )
    pdf.multi_cell(186, 4.6, letter_body)

    return bytes(pdf.output())


def build_medical_profile_pdf(user: UserProfile) -> bytes:
    """Render an official ClaimShield Personal Medical Summary & Emergency ID PDF."""
    med = user.medical_profile
    pdf = OfficialReportPDF(
        user.id.upper(), "OFFICIAL PERSONAL MEDICAL SUMMARY & EMERGENCY ID CARD"
    )
    pdf.add_page()

    _section_heading(pdf, "1. PATIENT IDENTITY & CONTACT")
    bmi = "-"
    if med.height_cm and med.weight_kg and med.height_cm > 40:
        bmi = f"{med.weight_kg / ((med.height_cm / 100) ** 2):.1f}"

    id_rows = [
        ("Full Name", user.name, "Email", user.email),
        ("Date of Birth / Age", f"{med.date_of_birth or '-'} / {med.age or '-'} yrs", "Gender", med.gender or "-"),
        ("Phone Number", med.phone or "-", "Blood Group", med.blood_group or "-"),
        ("Height / Weight / BMI", f"{med.height_cm or '-'} cm / {med.weight_kg or '-'} kg / {bmi}", "Organ Donor", "Yes" if med.organ_donor else "No"),
        ("Blood Pressure", med.blood_pressure or "-", "Fasting Sugar", med.blood_sugar_fasting or "-"),
        ("City", med.city or "-", "Address", med.address or "-"),
    ]
    pdf.set_draw_color(212, 212, 216)
    for k1, v1, k2, v2 in id_rows:
        pdf.set_font("Helvetica", "B", 7.8)
        pdf.set_text_color(82, 82, 91)
        pdf.cell(34, 6.2, _pdf_safe(k1), border=1)
        pdf.set_font("Helvetica", "", 7.8)
        pdf.set_text_color(24, 24, 27)
        pdf.cell(59, 6.2, _pdf_safe(v1)[:36], border=1)
        pdf.set_font("Helvetica", "B", 7.8)
        pdf.set_text_color(82, 82, 91)
        pdf.cell(31, 6.2, _pdf_safe(k2), border=1)
        pdf.set_font("Helvetica", "", 7.8)
        pdf.set_text_color(24, 24, 27)
        pdf.cell(62, 6.2, _pdf_safe(v2)[:38], border=1, new_x="LMARGIN", new_y="NEXT")

    _section_heading(pdf, "2. ALLERGIES & CLINICAL ALERTS")
    pdf.set_fill_color(255, 241, 242)
    pdf.set_draw_color(225, 29, 72)
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.set_text_color(159, 18, 57)
    allergy_txt = ", ".join(med.allergies) if med.allergies else "No known allergies recorded."
    pdf.multi_cell(186, 6, f"  ALLERGIES: {_pdf_safe(allergy_txt)}", border=1, fill=True)

    _section_heading(pdf, "3. MEDICAL HISTORY, MEDICATIONS & LIFESTYLE")
    history_rows = [
        ("Chronic Conditions", ", ".join(med.chronic_conditions) or "None recorded"),
        ("Current Medications", ", ".join(med.current_medications) or "None recorded"),
        ("Family Medical History", ", ".join(med.family_history) or "None recorded"),
        ("Vaccinations", ", ".join(med.vaccination_records) or "None recorded"),
        ("Lifestyle", f"Smoking: {med.smoking_status or '-'} | Alcohol: {med.alcohol_use or '-'}"),
        ("Past Surgeries", med.past_surgeries or "None recorded"),
        ("Clinical Notes", med.medical_notes or "None recorded"),
    ]
    for label, value in history_rows:
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(82, 82, 91)
        pdf.cell(46, 6.2, _pdf_safe(label), border=1)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(24, 24, 27)
        pdf.cell(140, 6.2, _pdf_safe(value)[:95], border=1, new_x="LMARGIN", new_y="NEXT")

    _section_heading(pdf, "4. PRIMARY DOCTOR, INSURANCE & EMERGENCY CONTACT")
    ins_rows = [
        ("Primary Doctor", f"{med.primary_doctor_name or '-'} ({med.primary_doctor_phone or '-'})"),
        ("Preferred Hospital", med.preferred_hospital or "-"),
        ("Coverage Scheme", _scheme_display(user.default_scheme)),
        ("Insurer / TPA", f"{user.insurer_name or '-'} | TPA: {med.tpa_name or '-'}"),
        ("Policy No. / Renewal", f"{med.policy_number or '-'} | Renewal: {med.policy_renewal_date or '-'}"),
        ("Sum Insured / Room Cap", f"{_inr(med.sum_insured) if med.sum_insured else '-'} | Room Cap: {_inr(user.default_room_limit)}/day"),
        ("ABHA / Ayushman ID", med.abha_id or "-"),
        ("Nominee Name", med.nominee_name or "-"),
        ("Emergency Contact", f"{med.emergency_contact_name or '-'} | {med.emergency_contact_phone or '-'}"),
    ]
    for label, value in ins_rows:
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(82, 82, 91)
        pdf.cell(46, 6.2, _pdf_safe(label), border=1)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(24, 24, 27)
        pdf.cell(140, 6.2, _pdf_safe(value)[:95], border=1, new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())
