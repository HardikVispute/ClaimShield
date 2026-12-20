import asyncio
import json
import math
from typing import Any, Optional

import httpx

from schemas import (
    DoctorIntakeRequest,
    DoctorIntakeResponse,
    DoctorQuestion,
    HospitalCostEstimate,
    HospitalRecommendation,
    HospitalRecommendRequest,
    HospitalRecommendResponse,
    MedicalProfile,
    UserProfile,
)
from services.cache import cache_get, cache_set, make_cache_key
from services.chat_assistant import GEMINI_MODELS, gemini_target, get_gemini_key

CITY_CENTERS: dict[str, tuple[float, float, str]] = {
    "nashik": (19.9975, 73.7898, "Nashik, Maharashtra"),
    "indore": (22.7196, 75.8577, "Indore, Madhya Pradesh"),
    "bhopal": (23.2599, 77.4126, "Bhopal, Madhya Pradesh"),
    "mumbai": (19.0760, 72.8777, "Mumbai, Maharashtra"),
    "delhi": (28.6139, 77.2090, "Delhi NCR"),
    "bengaluru": (12.9716, 77.5946, "Bengaluru, Karnataka"),
    "pune": (18.5204, 73.8567, "Pune, Maharashtra"),
    "hyderabad": (17.3850, 78.4867, "Hyderabad, Telangana"),
    "jaipur": (26.9124, 75.7873, "Jaipur, Rajasthan"),
}

THEME_PALETTE = [
    "#FB7185",
    "#38BDF8",
    "#34D399",
    "#FBBF24",
    "#A78BFA",
    "#F472B6",
    "#2DD4BF",
    "#FB923C",
]

OVERPASS_MIRRORS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)

HOSPITAL_DIRECTORY: list[dict[str, Any]] = [
    # --- NASHIK ---
    {
        "id": "nsk-wockhardt",
        "name": "Wockhardt Super Speciality Hospital",
        "area": "Mumbai Naka",
        "city": "Nashik",
        "lat": 19.9803,
        "lon": 73.7819,
        "rating": 4.6,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Neurology", "Orthopedics", "Pulmonology", "Gastroenterology", "Emergency"],
        "pmjay": False,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0253-6624444",
        "address": "Plot No. 166, Mumbai-Agra Highway, Mumbai Naka, Nashik",
    },
    {
        "id": "nsk-sahyadri",
        "name": "Sahyadri Super Speciality Hospital",
        "area": "Mumbai Naka",
        "city": "Nashik",
        "lat": 19.9817,
        "lon": 73.7867,
        "rating": 4.5,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Neurology", "Orthopedics", "Gastroenterology", "Pulmonology", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0253-6691666",
        "address": "Dr. B.R. Ambedkar Chowk, Wadala Road, Mumbai Naka, Nashik",
    },
    {
        "id": "nsk-apollo",
        "name": "Apollo Hospitals, Nashik",
        "area": "Panchavati",
        "city": "Nashik",
        "lat": 20.0252,
        "lon": 73.8165,
        "rating": 4.5,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Orthopedics", "Neurology", "Gastroenterology", "Women's Care", "Emergency"],
        "pmjay": False,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0253-2628500",
        "address": "Swaminarayan Nagar, New Adgaon Naka, Panchavati, Nashik",
    },
    {
        "id": "nsk-medicover",
        "name": "Ashoka Medicover Hospital",
        "area": "Indira Nagar / Wadala",
        "city": "Nashik",
        "lat": 19.9746,
        "lon": 73.7769,
        "rating": 4.4,
        "type": "Multi-Speciality",
        "specialties": ["Cardiology", "Orthopedics", "General Medicine", "Gastroenterology", "Women's Care", "ENT & Eye", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0253-6689999",
        "address": "S. No. 113/2, Wadala-Pathardi Road, Indira Nagar, Nashik",
    },
    {
        "id": "nsk-civil",
        "name": "District Civil Hospital, Nashik",
        "area": "Trimbak Road / CBS",
        "city": "Nashik",
        "lat": 20.0063,
        "lon": 73.7834,
        "rating": 4.0,
        "type": "Government / Teaching",
        "specialties": ["General Medicine", "Cardiology", "Orthopedics", "Gastroenterology", "Pulmonology", "Dermatology", "ENT & Eye", "Women's Care", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": False,
        "phone": "0253-2572038",
        "address": "Trimbak Road, Near CBS, Shalimar, Nashik",
    },
    {
        "id": "nsk-manavata",
        "name": "HCG Manavata Cancer & Multi-Speciality",
        "area": "Mumbai Naka",
        "city": "Nashik",
        "lat": 19.9852,
        "lon": 73.7812,
        "rating": 4.5,
        "type": "Super-Speciality",
        "specialties": ["General Medicine", "Pulmonology", "Gastroenterology", "ENT & Eye", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0253-6661111",
        "address": "Behind Shivang Auto, Mumbai Naka, Nashik",
    },
    {
        "id": "nsk-sixsigma",
        "name": "Six Sigma Medicare & Research",
        "area": "Mahatma Nagar",
        "city": "Nashik",
        "lat": 19.9949,
        "lon": 73.7604,
        "rating": 4.3,
        "type": "Multi-Speciality",
        "specialties": ["General Medicine", "Orthopedics", "Dermatology", "ENT & Eye", "Women's Care", "Emergency"],
        "pmjay": True,
        "cghs": False,
        "emergency": True,
        "nabh": True,
        "phone": "0253-2361666",
        "address": "Satgiri Nagar, Near Water Tank, Mahatma Nagar, Nashik",
    },
    {
        "id": "nsk-kims",
        "name": "KIMS Manavata Multi-Speciality Hospital",
        "area": "Gangapur Road",
        "city": "Nashik",
        "lat": 20.0085,
        "lon": 73.7720,
        "rating": 4.4,
        "type": "Multi-Speciality",
        "specialties": ["Cardiology", "Neurology", "General Medicine", "Dermatology", "Women's Care", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0253-2341500",
        "address": "Tidke Colony / Gangapur Road Link, Nashik",
    },
    # --- INDORE ---
    {
        "id": "ind-apollo",
        "name": "Apollo Hospitals, Vijay Nagar",
        "area": "Vijay Nagar",
        "city": "Indore",
        "lat": 22.7533,
        "lon": 75.8937,
        "rating": 4.6,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Orthopedics", "Neurology", "Pulmonology", "Gastroenterology", "Emergency"],
        "pmjay": False,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0731-2445566",
        "address": "Scheme No. 74C, Sector D, Vijay Nagar, Indore",
    },
    {
        "id": "ind-bombay",
        "name": "Bombay Hospital Indore",
        "area": "Ring Road",
        "city": "Indore",
        "lat": 22.7629,
        "lon": 75.9019,
        "rating": 4.5,
        "type": "Multi-Speciality",
        "specialties": ["Cardiology", "Orthopedics", "Neurology", "General Medicine", "Gastroenterology", "Women's Care", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0731-2558866",
        "address": "IDA Scheme No. 94/95, Eastern Ring Road, Indore",
    },
    {
        "id": "ind-carechl",
        "name": "CARE CHL Hospitals",
        "area": "AB Road / LIG",
        "city": "Indore",
        "lat": 22.7351,
        "lon": 75.8878,
        "rating": 4.5,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Pulmonology", "Neurology", "Gastroenterology", "General Medicine", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0731-6622111",
        "address": "AB Road, Near LIG Square, Indore",
    },
    {
        "id": "ind-medanta",
        "name": "Medanta Super Speciality Hospital",
        "area": "Vijay Nagar Square",
        "city": "Indore",
        "lat": 22.7506,
        "lon": 75.8963,
        "rating": 4.6,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Orthopedics", "Neurology", "Pulmonology", "ENT & Eye", "Emergency"],
        "pmjay": False,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0731-4747000",
        "address": "Plot No. PU-4, Commercial Block, Rasoma Square, Indore",
    },
    {
        "id": "ind-choithram",
        "name": "Choithram Hospital & Research Centre",
        "area": "Manik Bagh",
        "city": "Indore",
        "lat": 22.6874,
        "lon": 75.8473,
        "rating": 4.3,
        "type": "Multi-Speciality",
        "specialties": ["General Medicine", "Dermatology", "ENT & Eye", "Women's Care", "Orthopedics", "Gastroenterology", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0731-2362491",
        "address": "14, Manik Bagh Road, Indore",
    },
    {
        "id": "ind-myh",
        "name": "Maharaja Yeshwantrao (MY) Govt Hospital",
        "area": "MYH Campus / CRP Line",
        "city": "Indore",
        "lat": 22.7128,
        "lon": 75.8819,
        "rating": 4.0,
        "type": "Government / Teaching",
        "specialties": ["General Medicine", "Cardiology", "Orthopedics", "Gastroenterology", "Pulmonology", "Dermatology", "ENT & Eye", "Women's Care", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": False,
        "phone": "0731-2527301",
        "address": "AB Road, Near Shivaji Vatika, Indore",
    },
    {
        "id": "ind-shalby",
        "name": "Shalby Multi-Specialty Hospital",
        "area": "RNT Marg / Janjeerwala",
        "city": "Indore",
        "lat": 22.7243,
        "lon": 75.8772,
        "rating": 4.4,
        "type": "Multi-Speciality",
        "specialties": ["Orthopedics", "Cardiology", "General Medicine", "ENT & Eye", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0731-2503111",
        "address": "5 & 6, RS Bhandari Marg, Janjeerwala Square, Indore",
    },
    {
        "id": "ind-gk",
        "name": "Greater Kailash Hospital",
        "area": "Old Palasia",
        "city": "Indore",
        "lat": 22.7267,
        "lon": 75.8861,
        "rating": 4.2,
        "type": "Multi-Speciality",
        "specialties": ["Women's Care", "General Medicine", "Gastroenterology", "Dermatology", "ENT & Eye"],
        "pmjay": True,
        "cghs": False,
        "emergency": True,
        "nabh": True,
        "phone": "0731-2492101",
        "address": "11/2, Old Palasia, Indore",
    },
    # --- BHOPAL ---
    {
        "id": "bho-aiims",
        "name": "AIIMS Bhopal",
        "area": "Saket Nagar",
        "city": "Bhopal",
        "lat": 23.2068,
        "lon": 77.4593,
        "rating": 4.5,
        "type": "Government / Teaching",
        "specialties": ["Cardiology", "Neurology", "Orthopedics", "General Medicine", "Pulmonology", "Dermatology", "ENT & Eye", "Women's Care", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0755-2672317",
        "address": "Saket Nagar, AIIMS Campus, Bhopal",
    },
    {
        "id": "bho-bansal",
        "name": "Bansal Hospital",
        "area": "Shahpura",
        "city": "Bhopal",
        "lat": 23.2089,
        "lon": 77.4241,
        "rating": 4.5,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Orthopedics", "Gastroenterology", "Neurology", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "0755-4086000",
        "address": "Chuna Bhatti Road, Sector C, Shahpura, Bhopal",
    },
    # --- MUMBAI ---
    {
        "id": "mum-kem",
        "name": "KEM Hospital (Seth GS)",
        "area": "Parel",
        "city": "Mumbai",
        "lat": 19.0022,
        "lon": 72.8414,
        "rating": 4.4,
        "type": "Government / Teaching",
        "specialties": ["Cardiology", "Neurology", "General Medicine", "Orthopedics", "Pulmonology", "Dermatology", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "022-24107000",
        "address": "Acharya Donde Marg, Parel, Mumbai",
    },
    {
        "id": "mum-lilavati",
        "name": "Lilavati Hospital & Research Centre",
        "area": "Bandra West",
        "city": "Mumbai",
        "lat": 19.0510,
        "lon": 72.8286,
        "rating": 4.6,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Gastroenterology", "Neurology", "Orthopedics", "Emergency"],
        "pmjay": False,
        "cghs": False,
        "emergency": True,
        "nabh": True,
        "phone": "022-26751000",
        "address": "A-791, Bandra Reclamation, Bandra West, Mumbai",
    },
    {
        "id": "mum-fortis",
        "name": "Fortis Hospital Mulund",
        "area": "Mulund West",
        "city": "Mumbai",
        "lat": 19.1631,
        "lon": 72.9422,
        "rating": 4.5,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Orthopedics", "Pulmonology", "Women's Care", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "022-67994444",
        "address": "Mulund Goregaon Link Road, Mulund West, Mumbai",
    },
    # --- DELHI NCR ---
    {
        "id": "del-aiims",
        "name": "AIIMS New Delhi",
        "area": "Ansari Nagar",
        "city": "Delhi NCR",
        "lat": 28.5672,
        "lon": 77.2100,
        "rating": 4.7,
        "type": "Government / Teaching",
        "specialties": ["Cardiology", "Neurology", "General Medicine", "Pulmonology", "Orthopedics", "ENT & Eye", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "011-26588500",
        "address": "Sri Aurobindo Marg, Ansari Nagar, New Delhi",
    },
    {
        "id": "del-max",
        "name": "Max Super Speciality Hospital, Saket",
        "area": "Saket",
        "city": "Delhi NCR",
        "lat": 28.5275,
        "lon": 77.2121,
        "rating": 4.6,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Orthopedics", "Gastroenterology", "Neurology", "Women's Care", "Emergency"],
        "pmjay": False,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "011-26515050",
        "address": "1, 2 Press Enclave Marg, Saket, New Delhi",
    },
    # --- BENGALURU ---
    {
        "id": "blr-manipal",
        "name": "Manipal Hospital, Old Airport Road",
        "area": "HAL Old Airport Rd",
        "city": "Bengaluru",
        "lat": 12.9585,
        "lon": 77.6489,
        "rating": 4.5,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Neurology", "Gastroenterology", "Orthopedics", "Emergency"],
        "pmjay": False,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "080-25024444",
        "address": "98, HAL Old Airport Rd, Bengaluru",
    },
    {
        "id": "blr-stjohns",
        "name": "St. John's Medical College Hospital",
        "area": "Koramangala",
        "city": "Bengaluru",
        "lat": 12.9293,
        "lon": 77.6204,
        "rating": 4.4,
        "type": "Multi-Speciality",
        "specialties": ["General Medicine", "Dermatology", "ENT & Eye", "Women's Care", "Orthopedics", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "080-22065000",
        "address": "Sarjapur Road, Koramangala, Bengaluru",
    },
    # --- PUNE ---
    {
        "id": "pun-ruby",
        "name": "Ruby Hall Clinic",
        "area": "Sangamwadi",
        "city": "Pune",
        "lat": 18.5332,
        "lon": 73.8774,
        "rating": 4.5,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Neurology", "Gastroenterology", "Orthopedics", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "020-26163391",
        "address": "40, Sassoon Road, Pune",
    },
    {
        "id": "pun-sahyadri",
        "name": "Sahyadri Super Speciality Hospital",
        "area": "Deccan Gymkhana",
        "city": "Pune",
        "lat": 18.5137,
        "lon": 73.8396,
        "rating": 4.4,
        "type": "Multi-Speciality",
        "specialties": ["General Medicine", "Pulmonology", "Orthopedics", "Women's Care", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "020-67213000",
        "address": "Plot No. 30-C, Karve Road, Deccan Gymkhana, Pune",
    },
    # --- HYDERABAD ---
    {
        "id": "hyd-apollo",
        "name": "Apollo Hospitals Jubilee Hills",
        "area": "Jubilee Hills",
        "city": "Hyderabad",
        "lat": 17.4149,
        "lon": 78.4126,
        "rating": 4.6,
        "type": "Super-Speciality",
        "specialties": ["Cardiology", "Neurology", "Orthopedics", "Gastroenterology", "Emergency"],
        "pmjay": False,
        "cghs": True,
        "emergency": True,
        "nabh": True,
        "phone": "040-23607777",
        "address": "Film Nagar, Jubilee Hills, Hyderabad",
    },
    # --- JAIPUR ---
    {
        "id": "jai-sms",
        "name": "SMS Govt Hospital",
        "area": "JLN Marg",
        "city": "Jaipur",
        "lat": 26.9062,
        "lon": 75.8165,
        "rating": 4.3,
        "type": "Government / Teaching",
        "specialties": ["General Medicine", "Cardiology", "Orthopedics", "Dermatology", "ENT & Eye", "Emergency"],
        "pmjay": True,
        "cghs": True,
        "emergency": True,
        "nabh": False,
        "phone": "0141-2560291",
        "address": "JLN Marg, Jaipur",
    },
]

SPECIALTY_RULES: list[dict[str, Any]] = [
    {
        "key": "Cardiology",
        "en": "Cardiology & Heart Care",
        "hi": "हृदय रोग विभाग (कार्डियोलॉजी)",
        "body_tags": {"chest", "heart"},
        "keywords": ("chest", "heart", "palpitation", "angina", "bp", "pressure", "left arm", "tightness", "सीने", "दिल", "हृदय"),
        "red_flags": ("chest pain", "tightness", "left arm", "jaw", "sweating", "palpitation", "radiating", "spreading", "सीने में दर्द", "घबराहट", "जबड़े"),
        "opd": (500, 1200),
        "diag": (1800, 6500),
        "priv": (12000, 145000),
        "cghs": (7500, 95000),
        "pmjay": (0, 65000),
        "questions": [
            "Do I need an ECG and Troponin blood test right away?",
            "Could these symptoms be related to blood pressure or gastric reflux instead?",
            "If a procedure is needed, will NPPA caps and cashless insurance apply?",
        ],
        "doctor_questions_en": [
            ("q_quality", "How does the chest discomfort feel right now?", ["Squeezing / heavy pressure", "Sharp stabbing pain", "Burning / acidity feel", "Fast heartbeat"]),
            ("q_radiate", "Does the pain spread anywhere else?", ["Left arm, neck, or jaw", "Upper back", "Stays in one spot", "Not spreading"]),
            ("q_breath", "Do you also feel breathless, dizzy, or unusually sweaty?", ["Yes, breathless or sweaty", "Mild dizziness only", "No other symptoms"]),
        ],
        "doctor_questions_hi": [
            ("q_quality", "सीने में दर्द या बेचैनी किस तरह की लग रही है?", ["भारीपन या जकड़न", "तेज़ चुभन जैसा दर्द", "जलन या गैस जैसा", "दिल की धड़कन तेज़"]),
            ("q_radiate", "क्या यह दर्द शरीर के किसी और हिस्से में फैल रहा है?", ["बाएं हाथ, गर्दन या जबड़े में", "पीठ के ऊपरी हिस्से में", "एक ही जगह पर है", "नहीं फैल रहा"]),
            ("q_breath", "क्या साथ में सांस फूलना, चक्कर या ठंडा पसीना आ रहा है?", ["हां, सांस फूलना या पसीना", "हल्का चक्कर", "कोई अन्य लक्षण नहीं"]),
        ],
    },
    {
        "key": "Pulmonology",
        "en": "Pulmonology & Chest Care",
        "hi": "फेफड़े और श्वास रोग विभाग (पल्मोनोलॉजी)",
        "body_tags": {"breathing", "lungs"},
        "keywords": ("breath", "asthma", "wheeze", "cough", "lungs", "oxygen", "सांस", "खांसी", "फेफड़े", "दमा"),
        "red_flags": ("shortness of breath", "difficulty breathing", "cannot breathe", "low oxygen", "struggling", "सांस फूल"),
        "opd": (400, 1000),
        "diag": (1200, 4800),
        "priv": (6000, 48000),
        "cghs": (3500, 30000),
        "pmjay": (0, 22000),
        "questions": [
            "Should we check oxygen saturation (SpO2) and get a chest X-ray?",
            "Can this be managed with nebulization and inhalers at home?",
            "Are pulmonary function or allergy tests needed today?",
        ],
        "doctor_questions_en": [
            ("q_breath_trigger", "When is breathing most difficult for you?", ["Even while resting", "While walking or climbing stairs", "Mostly at night / lying flat", "Only during coughing"]),
            ("q_cough", "What kind of cough or phlegm do you have?", ["Dry persistent cough", "Yellow/green sputum", "Wheezing sound", "No cough"]),
            ("q_fever", "Do you also have fever or low SpO2 (<94%)?", ["Yes, high fever or low oxygen", "Mild fever", "No fever"]),
        ],
        "doctor_questions_hi": [
            ("q_breath_trigger", "सांस लेने में सबसे ज्यादा दिक्कत कब होती है?", ["आराम करते समय भी", "चलने या सीढ़ी चढ़ने पर", "रात में लेटने पर", "सिर्फ खांसी के समय"]),
            ("q_cough", "खांसी या बलगम किस प्रकार का है?", ["लगातार सूखी खांसी", "पीला/हरा बलगम", "सीटी जैसी आवाज", "खांसी नहीं है"]),
            ("q_fever", "क्या आपको बुखार या ऑक्सीजन में कमी (<94%) है?", ["हां, तेज बुखार या कम ऑक्सीजन", "हल्का बुखार", "बुखार नहीं है"]),
        ],
    },
    {
        "key": "Neurology",
        "en": "Neurology & Brain Care",
        "hi": "मस्तिष्क और नस विभाग (न्यूरोलॉजी)",
        "body_tags": {"head", "brain"},
        "keywords": ("migraine", "headache", "dizzy", "vertigo", "numb", "seizure", "faint", "nerve", "सिरदर्द", "चक्कर", "सुन्न"),
        "red_flags": ("faint", "seizure", "slurred", "vision loss", "sudden severe", "weakness on one side", "बेहोश", "दौरा"),
        "opd": (500, 1200),
        "diag": (1500, 7500),
        "priv": (8000, 65000),
        "cghs": (4500, 40000),
        "pmjay": (0, 32000),
        "questions": [
            "Is a CT/MRI scan necessary right now, or should we try medication first?",
            "Could dehydration, vision strain, or blood pressure trigger this headache?",
            "Which warning signs mean I should return to emergency immediately?",
        ],
        "doctor_questions_en": [
            ("q_onset", "How did the headache or dizziness start?", ["Suddenly like a thunderclap", "Gradually over hours", "Recurring episodes", "After screen/eye strain"]),
            ("q_neuro_flags", "Are you experiencing numbness, blurred vision, or trouble speaking?", ["Yes, numbness or vision change", "Room spinning (vertigo)", "Nausea/light sensitivity", "None of these"]),
            ("q_bp", "Have you checked your blood pressure today?", ["Very high BP", "Low BP", "Normal", "Haven't checked"]),
        ],
        "doctor_questions_hi": [
            ("q_onset", "सिरदर्द या चक्कर कैसे शुरू हुआ?", ["अचानक बहुत तेज शुरू हुआ", "धीरे-धीरे कुछ घंटों में", "बार-बार होने वाली समस्या", "स्क्रीन या थकान के बाद"]),
            ("q_neuro_flags", "क्या हाथ-पैर सुन्न होना, धुंधला दिखना या बोलने में दिक्कत है?", ["हां, सुन्नपन या धुंधलापन", "सिर घूमना (चक्कर)", "उल्टी जैसा या रोशनी से परेशानी", "इनमें से कुछ नहीं"]),
            ("q_bp", "क्या आज आपने अपना ब्लड प्रेशर चेक किया?", ["बहुत हाई बीपी", "लो बीपी", "सामान्य", "जांच नहीं की"]),
        ],
    },
    {
        "key": "Orthopedics",
        "en": "Orthopedics, Bones & Joints",
        "hi": "हड्डी और जोड़ रोग विभाग (ऑर्थोपेडिक्स)",
        "body_tags": {"bones", "joints", "back"},
        "keywords": ("knee", "bone", "fracture", "joint", "back pain", "spine", "sprain", "shoulder", "ankle", "हड्डी", "कमर", "जोड़", "घुटने"),
        "red_flags": ("fracture", "cannot walk", "cannot bear weight", "deformed", "accident", "फ्रैक्चर", "चोट"),
        "opd": (400, 1000),
        "diag": (800, 4500),
        "priv": (4500, 165000),
        "cghs": (2500, 95000),
        "pmjay": (0, 80000),
        "questions": [
            "Do I need an X-ray first before any MRI or bracing?",
            "Will physiotherapy resolve this without surgery?",
            "If an implant is ever needed, is it priced under the NPPA ceiling?",
        ],
        "doctor_questions_en": [
            ("q_injury", "Did this pain start after a fall, twist, or accident?", ["Yes, recent fall or injury", "Lifting heavy weight", "Gradual stiffness / wear", "No clear injury"]),
            ("q_mobility", "Can you move the joint or put weight on it?", ["Cannot walk / bear weight", "Painful but can move", "Stiff mostly in morning", "Swollen and warm"]),
            ("q_tingle", "Is there any tingling or pain shooting down your leg or arm?", ["Yes, shooting nerve pain", "Mild ache only", "No tingling"]),
        ],
        "doctor_questions_hi": [
            ("q_injury", "क्या यह दर्द गिरने, मोच या चोट के बाद शुरू हुआ?", ["हां, हाल ही में चोट या गिरना", "भारी वजन उठाने से", "धीरे-धीरे जकड़न", "कोई चोट नहीं"]),
            ("q_mobility", "क्या आप जोड़ हिला पा रहे हैं या पैर पर वजन रख पा रहे हैं?", ["चलना या वजन रखना असंभव", "दर्द के साथ हिल जाता है", "सुबह जकड़न ज्यादा", "सूजन और गर्माहट है"]),
            ("q_tingle", "क्या हाथ या पैर में झुनझुनी या नस जैसा खिंचाव है?", ["हां, नस में तेज दर्द", "हल्का दर्द", "कोई झुनझुनी नहीं"]),
        ],
    },
    {
        "key": "Gastroenterology",
        "en": "Gastroenterology & Abdominal Care",
        "hi": "पेट और पाचन रोग विभाग (गैस्ट्रोएंटरोलॉजी)",
        "body_tags": {"stomach", "abdomen"},
        "keywords": ("stomach", "abdomen", "appendix", "vomit", "nausea", "acidity", "liver", "gallbladder", "diarrhea", "पेट", "उल्टी", "दस्त"),
        "red_flags": ("lower right", "blood in vomit", "blood in stool", "appendix", "rigid", "severe cramp", "खून की उल्टी"),
        "opd": (400, 1000),
        "diag": (1200, 5000),
        "priv": (6000, 72000),
        "cghs": (3500, 45000),
        "pmjay": (0, 28000),
        "questions": [
            "Should we get an abdominal ultrasound and CBC blood test today?",
            "Can this be treated with IV fluids/medications or surgical review?",
            "What foods and fluids should I avoid over the next 48 hours?",
        ],
        "doctor_questions_en": [
            ("q_stomach_loc", "Where in your stomach is the discomfort strongest?", ["Upper center (burning/acidity)", "Lower right side", "Upper right after oily food", "All over / cramps"]),
            ("q_gi_symptoms", "Which other symptoms are present?", ["Repeated vomiting / unable to hold water", "Blood in vomit or stool", "Loose motions / diarrhea", "Just bloating & gas"]),
            ("q_appetite", "Are you able to drink water and keep light food down?", ["Cannot keep fluids down", "Very little appetite", "Eating normally"]),
        ],
        "doctor_questions_hi": [
            ("q_stomach_loc", "पेट के किस हिस्से में सबसे ज्यादा तकलीफ है?", ["ऊपरी हिस्से में जलन", "निचले दाहिने हिस्से में", "तैलीय खाने के बाद दाहिनी ओर", "पूरे पेट में मरोड़"]),
            ("q_gi_symptoms", "साथ में कौन-से अन्य लक्षण हैं?", ["लगातार उल्टी / पानी न रुकना", "उल्टी या शौच में खून", "दस्त", "सिर्फ गैस और भारीपन"]),
            ("q_appetite", "क्या आप पानी पी पा रहे हैं और हल्का खाना पच रहा है?", ["पानी भी नहीं रुक रहा", "भूख बहुत कम है", "सामान्य रूप से खा पा रहे हैं"]),
        ],
    },
    {
        "key": "Dermatology",
        "en": "Dermatology & Allergy Care",
        "hi": "त्वचा और एलर्जी विभाग (डर्मेटोलॉजी)",
        "body_tags": {"skin", "allergy"},
        "keywords": ("rash", "itch", "skin", "hives", "allergy", "swelling", "खुजली", "एलर्जी", "त्वचा", "दाने"),
        "red_flags": ("lip swelling", "throat swelling", "anaphylaxis", "difficulty breathing", "गले में सूजन"),
        "opd": (350, 800),
        "diag": (600, 2500),
        "priv": (1500, 12000),
        "cghs": (900, 7000),
        "pmjay": (0, 6000),
        "questions": [
            "Could this skin flare be triggered by a medicine, food, or allergen?",
            "Do we need an allergy panel or just topical treatment first?",
            "Which ingredients should I avoid based on my saved allergies?",
        ],
        "doctor_questions_en": [
            ("q_skin_trigger", "Did this appear after a new medicine, food, or insect bite?", ["After taking a medicine", "After food or outdoor exposure", "Gradual dry/itchy patches", "Unsure"]),
            ("q_swelling", "Is there swelling on your lips, eyelids, or throat?", ["Yes, lip/face/throat swelling", "Raised red welts (hives)", "Local rash/itching only"]),
        ],
        "doctor_questions_hi": [
            ("q_skin_trigger", "क्या यह किसी नई दवा, खाने या कीड़े के काटने के बाद शुरू हुआ?", ["दवा लेने के बाद", "खाने या बाहर जाने के बाद", "धीरे-धीरे रूखे/खुजली वाले दाने", "पता नहीं"]),
            ("q_swelling", "क्या होंठ, पलकों या गले में सूजन महसूस हो रही है?", ["हां, चेहरे या गले में सूजन", "उभरे हुए लाल चकत्ते", "सिर्फ त्वचा पर खुजली"]),
        ],
    },
    {
        "key": "ENT & Eye",
        "en": "ENT & Eye Care",
        "hi": "नाक, कान, गला व नेत्र विभाग (ENT / Eye)",
        "body_tags": {"ent", "eyes"},
        "keywords": ("ear", "throat", "tonsil", "sinus", "eye", "vision", "blurred", "कान", "गला", "आंख", "साइनस"),
        "red_flags": ("sudden vision loss", "eye injury", "अचानक धुंधलापन"),
        "opd": (350, 800),
        "diag": (500, 2200),
        "priv": (1500, 25000),
        "cghs": (800, 15000),
        "pmjay": (0, 12000),
        "questions": [
            "Is this viral or bacterial needing targeted drops/antibiotics?",
            "Do I need a nasal/ear check or eye pressure test today?",
            "What warning signs mean I should follow up early?",
        ],
        "doctor_questions_en": [
            ("q_ent_part", "Which symptom is troubling you most?", ["Eye redness / sudden blurred vision", "Ear pain / blocked hearing", "Severe sore throat / swallowing pain", "Sinus facial pressure"]),
            ("q_ent_duration", "Is there any pus/discharge, fever, or vision drop?", ["Sudden vision loss / eye injury", "Fever with discharge", "Mild irritation only"]),
        ],
        "doctor_questions_hi": [
            ("q_ent_part", "सबसे अधिक परेशानी किस हिस्से में है?", ["आंख लाल होना / अचानक धुंधला दिखना", "कान में दर्द / कम सुनाई देना", "गले में तेज दर्द / निगलने में दिक्कत", "साइनस / चेहरे में भारीपन"]),
            ("q_ent_duration", "क्या स्राव, बुखार या नजर कम होने की शिकायत है?", ["अचानक दिखना कम होना / आंख की चोट", "बुखार और स्राव", "सिर्फ हल्की जलन"]),
        ],
    },
    {
        "key": "Women's Care",
        "en": "Obstetrics & Gynecology",
        "hi": "स्त्री एवं प्रसूति रोग विभाग",
        "body_tags": {"womens"},
        "keywords": ("pregnan", "period", "pelvic", "gynec", "pcod", "pcos", "गर्भावस्था", "पीरियड"),
        "red_flags": ("heavy bleeding", "pregnancy pain", "गर्भावस्था में दर्द"),
        "opd": (450, 1000),
        "diag": (1000, 4000),
        "priv": (4000, 55000),
        "cghs": (2500, 35000),
        "pmjay": (0, 25000),
        "questions": [
            "Do we need a pelvic ultrasound or hormone blood test today?",
            "Are maternity or day-care treatments covered cashlessly here?",
            "What follow-up schedule should I plan?",
        ],
        "doctor_questions_en": [
            ("q_womens_ctx", "Which best describes your concern?", ["Pelvic pain or irregular cycle", "Pregnancy care / checkup", "Hormonal / PCOD symptoms", "Heavy bleeding / acute pain"]),
            ("q_womens_urg", "Are you experiencing heavy bleeding, faintness, or pregnancy pain?", ["Yes, urgent bleeding or severe pain", "Mild cramps / discomfort", "Routine consultation"]),
        ],
        "doctor_questions_hi": [
            ("q_womens_ctx", "आपकी मुख्य समस्या क्या है?", ["पेट के निचले हिस्से में दर्द / अनियमित पीरियड", "गर्भावस्था जांच", "हार्मोनल / PCOD समस्या", "अधिक रक्तस्राव / तेज दर्द"]),
            ("q_womens_urg", "क्या अधिक रक्तस्राव, चक्कर या गर्भावस्था के दौरान दर्द है?", ["हां, अधिक रक्तस्राव या तेज दर्द", "हल्का दर्द", "सामान्य जांच"]),
        ],
    },
    {
        "key": "General Medicine",
        "en": "General Medicine & Fever Care",
        "hi": "सामान्य चिकित्सा और बुखार देखभाल",
        "body_tags": {"fever", "general", "dental"},
        "keywords": ("fever", "dengue", "malaria", "typhoid", "weak", "fatigue", "cold", "viral", "tooth", "बुखार", "डेंगू", "कमजोरी"),
        "red_flags": ("high fever", "104", "platelet", "unconscious", "confusion", "तेज बुखार", "प्लेटलेट"),
        "opd": (300, 750),
        "diag": (700, 3200),
        "priv": (2500, 38000),
        "cghs": (1500, 24000),
        "pmjay": (0, 18000),
        "questions": [
            "Should we run a CBC, Dengue NS1, or Typhoid panel today?",
            "Can I recover safely at home with hydration and oral medicines?",
            "What platelet count or temperature needs hospital admission?",
        ],
        "doctor_questions_en": [
            ("q_temp", "How high is your fever or weakness?", ["High fever >102°F with chills", "Moderate 100–102°F", "Low fever / body ache", "No fever — general checkup"]),
            ("q_dengue", "Any severe joint/eye pain, rash, or vomiting?", ["Yes, severe body ache & vomiting", "Mild fatigue only", "No"]),
            ("q_hydration", "Are you able to drink fluids and pass urine normally?", ["Not keeping fluids down / very weak", "Drinking adequately", "Normal"]),
        ],
        "doctor_questions_hi": [
            ("q_temp", "बुखार या कमजोरी कितनी है?", ["तेज बुखार >102°F और कंपकंपी", "मध्यम बुखार 100–102°F", "हल्का बुखार / बदन दर्द", "बुखार नहीं — सामान्य जांच"]),
            ("q_dengue", "क्या जोड़ों/आंखों के पीछे दर्द, दाने या उल्टी है?", ["हां, तेज दर्द और उल्टी", "हल्की थकान", "नहीं"]),
            ("q_hydration", "क्या आप पर्याप्त पानी पी पा रहे हैं?", ["पानी नहीं रुक रहा / बहुत कमजोरी", "ठीक से पी पा रहे हैं", "सामान्य"]),
        ],
    },
]


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _match_rule(body_areas: list[str], text_blob: str) -> dict[str, Any]:
    text = f"{text_blob} {' '.join(body_areas)}".lower()
    body_set = {b.lower().strip() for b in body_areas}

    best_rule = SPECIALTY_RULES[-1]
    best_score = -1
    for rule in SPECIALTY_RULES:
        score = 0
        if body_set & rule["body_tags"]:
            score += 4
        for kw in rule["keywords"]:
            if kw in text:
                score += 2
        if score > best_score:
            best_score = score
            best_rule = rule
    return best_rule


def _infer_specialty(req: HospitalRecommendRequest) -> tuple[dict[str, Any], str]:
    answers_text = " ".join(req.doctor_answers.values())
    combined_text = f"{req.symptoms_text} {answers_text}".strip()
    best_rule = _match_rule(req.body_areas, combined_text)

    lower_all = f"{combined_text} {' '.join(req.body_areas)}".lower()
    urgent_answer_phrases = (
        "left arm",
        "breathless",
        "sweaty",
        "resting",
        "low oxygen",
        "<94%",
        "thunderclap",
        "numbness",
        "cannot walk",
        "bear weight",
        "cannot keep fluids",
        "blood in vomit",
        "lower right",
        "lip/face/throat swelling",
        "vision loss",
        "urgent bleeding",
        ">102°f",
        "बाएं हाथ",
        "सांस फूलना",
        "पसीना",
        "आराम करते",
        "सुन्नपन",
        "चलना या वजन",
        "खून",
        "निचले दाहिने",
        "गले में सूजन",
        "दिखना कम",
        "रक्तस्राव",
    )

    is_urgent = req.pain_level >= 8 or any(p in lower_all for p in urgent_answer_phrases)
    if not is_urgent:
        for rf in best_rule["red_flags"]:
            if rf in lower_all:
                is_urgent = True
                break

    if is_urgent:
        urgency = "urgent"
    elif req.pain_level >= 5 or req.duration in ("1+ week", "Long-term"):
        urgency = "soon"
    else:
        urgency = "routine"

    return best_rule, urgency


async def generate_doctor_intake(
    req: DoctorIntakeRequest,
    user: Optional[UserProfile] = None,
) -> DoctorIntakeResponse:
    """Ask targeted OPQRST-style clinical follow-up questions before ranking hospitals."""
    rule = _match_rule(req.body_areas, req.chief_complaint)
    lang = req.lang
    dept_label = rule["hi"] if lang == "hi" else rule["en"]

    profile_note = None
    if user:
        med = user.medical_profile
        bits = []
        if med.allergies:
            bits.append(
                f"Saved allergies: {', '.join(med.allergies)}"
                if lang == "en"
                else f"दर्ज एलर्जी: {', '.join(med.allergies)}"
            )
        if med.chronic_conditions:
            bits.append(
                f"Conditions: {', '.join(med.chronic_conditions)}"
                if lang == "en"
                else f"पुरानी स्थितियां: {', '.join(med.chronic_conditions)}"
            )
        if bits:
            profile_note = " · ".join(bits)

    raw_qs = rule["doctor_questions_hi"] if lang == "hi" else rule["doctor_questions_en"]
    questions = [
        DoctorQuestion(id=qid, question=qtext, options=opts)
        for qid, qtext, opts in raw_qs
    ]

    if lang == "hi":
        greeting = (
            f"सही डॉक्टर और सटीक अनुमानित खर्च बताने के लिए मुझे {dept_label} से जुड़े "
            f"{len(questions)} छोटे सवाल पूछने दीजिए:"
        )
    else:
        greeting = (
            f"Let me ask {len(questions)} quick clinical questions—just like a doctor during triage—so "
            f"we match the safest hospital and accurate costs for {dept_label}:"
        )

    # Optionally tailor questions using Gemini if user wrote a detailed chief complaint
    api_key = get_gemini_key()
    if api_key and len(req.chief_complaint.strip()) >= 12:
        cache_key = make_cache_key(
            "doctor_intake",
            req.chief_complaint.strip().lower(),
            tuple(sorted(req.body_areas)),
            lang,
        )
        cached = cache_get(cache_key)
        if cached:
            return DoctorIntakeResponse(
                greeting=cached["greeting"],
                suspected_department=dept_label,
                questions=[DoctorQuestion(**q) for q in cached["questions"]],
                profile_note=profile_note,
            )

        prompt = (
            "You are a warm Indian triage doctor interviewing a patient before recommending a nearby hospital. "
            "Return strict JSON: {greeting: string, questions: [{id: string, question: string, options: string[3..4]}]}. "
            f"Ask exactly 3 targeted follow-up questions in {'Hindi (Devanagari)' if lang == 'hi' else 'clear English'} "
            "about onset, severity/radiation, and red-flag symptoms (never diagnose). Keep each option under 6 words.\n"
            f"Body areas: {req.body_areas}. Chief complaint: {req.chief_complaint}. "
            f"Medical profile note: {profile_note or 'none'}."
        )
        payload = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": 480,
                "responseMimeType": "application/json",
            },
        }
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                for model in GEMINI_MODELS:
                    url, headers = gemini_target(api_key, model)
                    resp = await client.post(url, headers=headers, json=payload)
                    if resp.status_code != 200:
                        continue
                    parts = (
                        (resp.json().get("candidates") or [{}])[0]
                        .get("content", {})
                        .get("parts", [])
                    )
                    raw = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
                    if not raw:
                        continue
                    parsed = json.loads(raw)
                    g_txt = str(parsed.get("greeting") or greeting).strip()
                    q_list = []
                    for idx, item in enumerate((parsed.get("questions") or [])[:3]):
                        qt = str(item.get("question") or "").strip()
                        opts = [str(o).strip() for o in (item.get("options") or []) if str(o).strip()][:4]
                        if qt and len(opts) >= 2:
                            q_list.append(
                                DoctorQuestion(
                                    id=str(item.get("id") or f"dq_{idx}"),
                                    question=qt,
                                    options=opts,
                                )
                            )
                    if len(q_list) >= 2:
                        cache_set(
                            cache_key,
                            "doctor_intake",
                            {
                                "greeting": g_txt,
                                "questions": [q.model_dump() for q in q_list],
                            },
                            ttl_seconds=21600,
                        )
                        return DoctorIntakeResponse(
                            greeting=g_txt,
                            suspected_department=dept_label,
                            questions=q_list,
                            profile_note=profile_note,
                        )
        except Exception:
            pass

    return DoctorIntakeResponse(
        greeting=greeting,
        suspected_department=dept_label,
        questions=questions,
        profile_note=profile_note,
    )


async def _reverse_geocode(lat: float, lon: float) -> Optional[str]:
    cache_key = make_cache_key("nominatim_rev", round(lat, 2), round(lon, 2))
    cached = cache_get(cache_key)
    if cached and cached.get("label"):
        return str(cached["label"])

    try:
        async with httpx.AsyncClient(timeout=4.5) as client:
            resp = await client.get(
                "https://nominatim.openstreetmap.org/reverse",
                params={"format": "jsonv2", "lat": lat, "lon": lon, "zoom": 12},
                headers={"User-Agent": "ClaimShield-HealthApp/1.0"},
            )
            if resp.status_code != 200:
                return None
            addr = resp.json().get("address") or {}
            city = (
                addr.get("city")
                or addr.get("town")
                or addr.get("state_district")
                or addr.get("county")
                or ""
            )
            state = addr.get("state") or ""
            suburb = addr.get("suburb") or addr.get("neighbourhood") or ""
            parts = [p for p in (suburb, city, state) if p]
            # Avoid duplicates while keeping readable format
            dedup: list[str] = []
            for p in parts:
                if p not in dedup:
                    dedup.append(p)
            label = ", ".join(dedup[:2]) if dedup else None
            if label:
                cache_set(cache_key, "nominatim_rev", {"label": label}, ttl_seconds=86400)
            return label
    except Exception:
        return None


async def _forward_geocode(city_query: str) -> Optional[tuple[float, float, str]]:
    clean = city_query.strip()
    if not clean:
        return None
    cache_key = make_cache_key("nominatim_fwd", clean.lower())
    cached = cache_get(cache_key)
    if cached and cached.get("lat") is not None:
        return float(cached["lat"]), float(cached["lon"]), str(cached["label"])

    try:
        async with httpx.AsyncClient(timeout=4.5) as client:
            resp = await client.get(
                "https://nominatim.openstreetmap.org/search",
                params={
                    "format": "jsonv2",
                    "limit": 1,
                    "q": f"{clean}, India",
                    "addressdetails": 1,
                },
                headers={"User-Agent": "ClaimShield-HealthApp/1.0"},
            )
            if resp.status_code != 200:
                return None
            results = resp.json()
            if not results:
                return None
            top = results[0]
            lat = float(top["lat"])
            lon = float(top["lon"])
            addr = top.get("address") or {}
            city_name = addr.get("city") or addr.get("town") or addr.get("state_district") or clean.title()
            state = addr.get("state") or ""
            label = f"{city_name}, {state}".strip(", ")
            cache_set(
                cache_key,
                "nominatim_fwd",
                {"lat": lat, "lon": lon, "label": label},
                ttl_seconds=86400,
            )
            return lat, lon, label
    except Exception:
        return None


async def _fetch_nominatim_hospitals(
    lat: float,
    lon: float,
    default_city: str,
    specialty: str,
) -> list[dict[str, Any]]:
    delta_lat = 0.14
    delta_lon = 0.16
    viewbox = f"{lon - delta_lon},{lat + delta_lat},{lon + delta_lon},{lat - delta_lat}"
    try:
        async with httpx.AsyncClient(timeout=5.5) as client:
            resp = await client.get(
                "https://nominatim.openstreetmap.org/search",
                params={
                    "format": "jsonv2",
                    "q": "hospital",
                    "viewbox": viewbox,
                    "bounded": 1,
                    "limit": 12,
                    "addressdetails": 1,
                },
                headers={"User-Agent": "ClaimShield-HealthApp/1.0"},
            )
            if resp.status_code != 200:
                return []
            elements = resp.json()
    except Exception:
        return []

    found: list[dict[str, Any]] = []
    seen_names: set[str] = set()
    for idx, el in enumerate(elements):
        raw_display = str(el.get("display_name") or "").strip()
        name = (el.get("name") or raw_display.split(",")[0] or "").strip()
        if not name or len(name) < 3 or name.lower() in seen_names:
            continue
        seen_names.add(name.lower())

        try:
            h_lat = float(el["lat"])
            h_lon = float(el["lon"])
        except Exception:
            continue

        addr = el.get("address") or {}
        lower_name = name.lower()
        is_govt = any(
            w in lower_name
            for w in ("govt", "government", "civil", "district", "medical college", "aiims", "esic", "municipal", "igm", "gmch")
        )
        is_super = any(
            w in lower_name
            for w in ("apollo", "wockhardt", "sahyadri", "fortis", "medanta", "max", "manipal", "super", "heart", "cardiac", "kims", "multispecial", "multi-special")
        )
        h_type = (
            "Government / Teaching"
            if is_govt
            else ("Super-Speciality" if is_super else "Multi-Speciality")
        )
        city_val = addr.get("city") or addr.get("town") or addr.get("state_district") or default_city
        area_val = addr.get("suburb") or addr.get("neighbourhood") or addr.get("road") or city_val
        short_addr = ", ".join(
            p for p in (addr.get("road"), addr.get("suburb"), city_val) if p
        ) or raw_display

        found.append(
            {
                "id": f"nom-{el.get('place_id', idx)}",
                "name": name,
                "area": area_val,
                "city": city_val,
                "lat": h_lat,
                "lon": h_lon,
                "rating": 4.2 if is_govt else (4.5 if is_super else 4.3),
                "type": h_type,
                "specialties": [specialty, "General Medicine", "Emergency"],
                "pmjay": True if is_govt else (idx % 2 == 0),
                "cghs": is_govt or is_super,
                "emergency": True,
                "nabh": is_super or (not is_govt and idx % 2 == 0),
                "phone": "Call hospital reception / 108 Emergency",
                "address": short_addr,
            }
        )
        if len(found) >= 10:
            break
    return found


async def _fetch_live_osm_hospitals(
    lat: float,
    lon: float,
    default_city: str,
    specialty: str,
) -> list[dict[str, Any]]:
    cache_key = make_cache_key("osm_hospitals_v3", round(lat, 2), round(lon, 2))
    cached = cache_get(cache_key)
    if cached and isinstance(cached.get("items"), list):
        return cached["items"]

    query = (
        f'[out:json][timeout:3];'
        f'(node["amenity"="hospital"](around:15000,{lat},{lon});'
        f'way["amenity"="hospital"](around:15000,{lat},{lon}););'
        f'out center 15;'
    )
    elements: list[dict[str, Any]] = []

    async def _query_mirror(endpoint: str) -> list[dict[str, Any]]:
        try:
            async with httpx.AsyncClient(timeout=3.2) as client:
                resp = await client.post(endpoint, data={"data": query})
                if resp.status_code == 200:
                    data = resp.json().get("elements", [])
                    if isinstance(data, list):
                        return data
        except Exception:
            pass
        return []

    mirror_results = await asyncio.gather(
        *(_query_mirror(ep) for ep in OVERPASS_MIRRORS),
        return_exceptions=True,
    )
    for res in mirror_results:
        if isinstance(res, list) and res:
            elements = res
            break

    found: list[dict[str, Any]] = []
    seen_names: set[str] = set()
    for idx, el in enumerate(elements):
        tags = el.get("tags") or {}
        name = (tags.get("name") or "").strip()
        if not name or len(name) < 3 or name.lower() in seen_names:
            continue
        seen_names.add(name.lower())

        h_lat = el.get("lat") or (el.get("center") or {}).get("lat")
        h_lon = el.get("lon") or (el.get("center") or {}).get("lon")
        if h_lat is None or h_lon is None:
            continue

        lower_name = name.lower()
        is_govt = any(
            w in lower_name
            for w in ("govt", "government", "civil", "district", "medical college", "aiims", "esic", "municipal")
        )
        is_super = any(
            w in lower_name
            for w in ("apollo", "wockhardt", "sahyadri", "fortis", "medanta", "max", "manipal", "super", "heart", "cardiac")
        )
        h_type = (
            "Government / Teaching"
            if is_govt
            else ("Super-Speciality" if is_super else "Multi-Speciality")
        )
        found.append(
            {
                "id": f"osm-{el.get('id', idx)}",
                "name": name,
                "area": tags.get("addr:suburb") or tags.get("addr:street") or tags.get("addr:neighbourhood") or "Nearby",
                "city": tags.get("addr:city") or default_city,
                "lat": float(h_lat),
                "lon": float(h_lon),
                "rating": 4.1 if is_govt else (4.5 if is_super else 4.3),
                "type": h_type,
                "specialties": [specialty, "General Medicine", "Emergency"],
                "pmjay": True if is_govt else (idx % 2 == 0),
                "cghs": is_govt or is_super,
                "emergency": True,
                "nabh": is_super or (not is_govt and idx % 2 == 0),
                "phone": tags.get("phone") or tags.get("contact:phone") or "Call hospital reception / 108 Emergency",
                "address": (
                    tags.get("addr:full")
                    or ", ".join(p for p in (tags.get("addr:street"), tags.get("addr:suburb"), tags.get("addr:city") or default_city) if p)
                ),
            }
        )
        if len(found) >= 10:
            break

    if len(found) < 3:
        nom_items = await _fetch_nominatim_hospitals(lat, lon, default_city, specialty)
        for item in nom_items:
            if item["name"].lower() not in seen_names:
                seen_names.add(item["name"].lower())
                found.append(item)

    if found:
        cache_set(cache_key, "osm_hospitals_v3", {"items": found[:10]}, ttl_seconds=43200)
    return found[:10]


def _tier_multiplier(h_type: str) -> float:
    if h_type == "Government / Teaching":
        return 0.12
    if h_type == "Super-Speciality":
        return 1.25
    return 1.0


def _fmt_range(lo: int, hi: int) -> str:
    return f"₹{lo:,} – ₹{hi:,}"


def _build_costs(rule: dict[str, Any], h_type: str, pmjay: bool, cghs: bool) -> HospitalCostEstimate:
    mult = _tier_multiplier(h_type)
    if h_type == "Government / Teaching":
        return HospitalCostEstimate(
            opd_fee="₹10 – ₹50 (Govt OPD)",
            diagnostics_range="₹150 – ₹900",
            treatment_range="₹500 – ₹8,500",
            pmjay_estimate="₹0 (Cashless under Ayushman Bharat)" if pmjay else "Govt subsidized",
            cghs_estimate="Covered / Govt rates",
            private_estimate="₹500 – ₹12,000",
        )

    opd_lo = round(rule["opd"][0] * mult / 50) * 50
    opd_hi = round(rule["opd"][1] * mult / 50) * 50
    d_lo = round(rule["diag"][0] * mult / 100) * 100
    d_hi = round(rule["diag"][1] * mult / 100) * 100
    p_lo = round(rule["priv"][0] * mult / 500) * 500
    p_hi = round(rule["priv"][1] * mult / 500) * 500
    c_lo, c_hi = rule["cghs"]
    _, pm_hi = rule["pmjay"]

    return HospitalCostEstimate(
        opd_fee=f"₹{opd_lo:,} – ₹{opd_hi:,}",
        diagnostics_range=_fmt_range(d_lo, d_hi),
        treatment_range=_fmt_range(p_lo, p_hi),
        pmjay_estimate="₹0 Cashless (Eligible Package)" if pmjay else "Self-pay / Private Insurance",
        cghs_estimate=_fmt_range(c_lo, c_hi) if cghs else "Standard private tariff",
        private_estimate=_fmt_range(p_lo, p_hi) + (f" (PM-JAY cap ~₹{pm_hi:,})" if pmjay and pm_hi else ""),
    )


def _build_profile_notes(med: Optional[MedicalProfile], user: Optional[UserProfile], lang: str) -> list[str]:
    if not user or not med:
        return []
    notes: list[str] = []
    if med.allergies:
        joined = ", ".join(med.allergies)
        notes.append(
            f"एलर्जी चेतावनी: डॉक्टर को बताएं कि आपको इनसे एलर्जी है — {joined}।"
            if lang == "hi"
            else f"Allergy alert saved in profile: inform the doctor immediately about allergies to {joined}."
        )
    if med.chronic_conditions:
        joined = ", ".join(med.chronic_conditions)
        notes.append(
            f"पूर्व स्वास्थ्य स्थितियां ({joined}) ध्यान में रखकर विभाग चुना गया है।"
            if lang == "hi"
            else f"Saved conditions ({joined}) factored into specialist matching."
        )
    if med.current_medications:
        joined = ", ".join(med.current_medications[:4])
        notes.append(
            f"वर्तमान दवाएं ({joined}) ओपीडी पर्ची में साथ दिखाएं।"
            if lang == "hi"
            else f"Keep your saved medication list ({joined}) ready to avoid drug interactions."
        )
    if user.insurer_name or med.blood_group:
        parts = []
        if med.blood_group:
            parts.append(f"Blood group: {med.blood_group}")
        if user.insurer_name:
            parts.append(f"Insurer: {user.insurer_name}")
        notes.append(" · ".join(parts))
    return notes


async def _maybe_gemini_guidance(
    req: HospitalRecommendRequest,
    rule: dict[str, Any],
    urgency: str,
    med: Optional[MedicalProfile],
) -> tuple[str, str, list[str], str]:
    ans_summary = "; ".join(f"{k}: {v}" for k, v in req.doctor_answers.items() if v)
    default_en = (
        f"Based on your checkup responses (pain {req.pain_level}/10, duration: {req.duration}), "
        f"starting with {rule['en']} is recommended. "
        + (
            "Your symptoms include urgent warning signs — visit a 24x7 emergency desk right away or book an ambulance via 108 / 112 / Blinkit below."
            if urgency == "urgent"
            else (
                "Consider booking a priority outpatient consultation within 24–48 hours along with baseline tests."
                if urgency == "soon"
                else "A standard OPD consultation with basic screening tests is an appropriate first step."
            )
        )
    )
    default_hi = (
        f"आपके उत्तरों (दर्द स्तर {req.pain_level}/10, अवधि: {req.duration}) के आधार पर "
        f"{rule['hi']} से परामर्श लेना उचित है। "
        + (
            "लक्षणों की गंभीरता देखते हुए तुरंत 24x7 इमरजेंसी डेस्क पर जाएं या नीचे से 108 / 112 / Blinkit एम्बुलेंस बुक करें।"
            if urgency == "urgent"
            else (
                "अगले 24–48 घंटों में ओपीडी परामर्श और शुरुआती जांच कराने की सलाह दी जाती है।"
                if urgency == "soon"
                else "सामान्य ओपीडी परामर्श और बुनियादी जांच से शुरुआत करना सुरक्षित रहेगा।"
            )
        )
    )

    api_key = get_gemini_key()
    if not api_key or (len(req.symptoms_text.strip()) < 6 and not ans_summary):
        return default_en, default_hi, list(rule["questions"]), "clinical_rules"

    cache_key = make_cache_key(
        "triage_v2",
        req.symptoms_text.strip().lower(),
        ans_summary.lower(),
        tuple(sorted(req.body_areas)),
        req.pain_level,
        req.duration,
        req.lang,
        tuple(sorted(med.chronic_conditions)) if med else (),
    )
    cached = cache_get(cache_key)
    if cached:
        return cached["summary_en"], cached["summary_hi"], cached["questions"], "gemini"

    med_ctx = ""
    if med:
        med_ctx = (
            f"Patient context: age={med.age or 'unknown'}, conditions={med.chronic_conditions}, "
            f"allergies={med.allergies}, medications={med.current_medications}."
        )

    prompt = (
        "Return strict JSON with keys summary_en (2-3 calm sentences guiding the patient safely without diagnosing), "
        "summary_hi (2-3 natural Hindi sentences translating that guidance), and questions (array of 3 concise questions in the user's chosen language to ask the doctor).\n"
        f"Chosen language for questions: {'Hindi' if req.lang == 'hi' else 'English'}.\n"
        f"Matched specialty: {rule['en']}. Urgency: {urgency}. Pain: {req.pain_level}/10. Duration: {req.duration}.\n"
        f"Body areas: {req.body_areas}. Symptoms: {req.symptoms_text}. Doctor checkup answers: {ans_summary}.\n{med_ctx}"
    )
    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 420,
            "responseMimeType": "application/json",
        },
    }

    async with httpx.AsyncClient(timeout=6.0) as client:
        for model in GEMINI_MODELS:
            url, headers = gemini_target(api_key, model)
            try:
                resp = await client.post(url, headers=headers, json=payload)
                if resp.status_code != 200:
                    continue
                parts = (
                    (resp.json().get("candidates") or [{}])[0]
                    .get("content", {})
                    .get("parts", [])
                )
                raw = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
                if not raw:
                    continue
                parsed = json.loads(raw)
                s_en = str(parsed.get("summary_en") or default_en).strip()
                s_hi = str(parsed.get("summary_hi") or default_hi).strip()
                qs = [str(q).strip() for q in (parsed.get("questions") or []) if str(q).strip()][:3]
                if len(qs) == 3:
                    cache_set(
                        cache_key,
                        "triage_v2",
                        {"summary_en": s_en, "summary_hi": s_hi, "questions": qs},
                        ttl_seconds=21600,
                    )
                    return s_en, s_hi, qs, "gemini"
            except Exception:
                continue

    return default_en, default_hi, list(rule["questions"]), "clinical_rules"


def _merge_curated_and_osm(
    curated_nearby: list[dict[str, Any]],
    osm_items: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    merged = list(curated_nearby)
    for osm in osm_items:
        osm_name = osm["name"].lower()
        duplicate = False
        for c in curated_nearby:
            c_words = set(w for w in c["name"].lower().replace(",", "").split() if len(w) > 3)
            o_words = set(w for w in osm_name.replace(",", "").split() if len(w) > 3)
            overlap = len(c_words & o_words)
            near = _haversine_km(c["lat"], c["lon"], osm["lat"], osm["lon"]) < 0.8
            if overlap >= 2 or (overlap >= 1 and near):
                duplicate = True
                break
        if not duplicate:
            merged.append(osm)
    return merged


async def recommend_hospitals(
    req: HospitalRecommendRequest,
    user: Optional[UserProfile] = None,
) -> HospitalRecommendResponse:
    med = user.medical_profile if user else None
    rule, urgency = _infer_specialty(req)
    dept_key = rule["key"]

    # Run Gemini triage guidance concurrently with geocoding & live hospital search
    guidance_task = asyncio.create_task(
        _maybe_gemini_guidance(req, rule, urgency, med)
    )

    requested_city = (req.city or (med.city if med else "") or "").strip()
    matched_city_key = next(
        (k for k in CITY_CENTERS if k in requested_city.lower()),
        None,
    )

    if req.latitude is not None and req.longitude is not None:
        center_lat, center_lon = req.latitude, req.longitude
        rev_label, osm_items = await asyncio.gather(
            _reverse_geocode(center_lat, center_lon),
            _fetch_live_osm_hospitals(center_lat, center_lon, "Your Area", dept_key),
        )
        default_city_name = (rev_label.split(",")[0].strip() if rev_label else "Your Area")
        location_label = rev_label or f"Near ({center_lat:.3f}, {center_lon:.3f})"
        if default_city_name != "Your Area":
            osm_items = [
                {**item, "city": default_city_name}
                if item.get("city") == "Your Area"
                else item
                for item in osm_items
            ]

        curated_nearby = [
            h for h in HOSPITAL_DIRECTORY
            if _haversine_km(center_lat, center_lon, h["lat"], h["lon"]) <= 30.0
        ]
        if curated_nearby and osm_items:
            pool = _merge_curated_and_osm(curated_nearby, osm_items)
            source = "live_osm_plus_curated"
        elif osm_items:
            pool = osm_items
            source = "live_osm"
        elif curated_nearby:
            pool = curated_nearby
            source = "curated_directory"
        else:
            # Nearest curated city only as absolute last resort when offline
            closest = min(
                HOSPITAL_DIRECTORY,
                key=lambda h: _haversine_km(center_lat, center_lon, h["lat"], h["lon"]),
            )
            pool = [h for h in HOSPITAL_DIRECTORY if h["city"] == closest["city"]]
            source = "curated_directory"
    elif matched_city_key:
        center_lat, center_lon, location_label = CITY_CENTERS[matched_city_key]
        curated_nearby = [
            h for h in HOSPITAL_DIRECTORY
            if h["city"].lower().startswith(matched_city_key[:4])
        ]
        osm_items = await _fetch_live_osm_hospitals(
            center_lat, center_lon, location_label.split(",")[0], dept_key
        )
        if osm_items:
            pool = _merge_curated_and_osm(curated_nearby, osm_items)
            source = "live_osm_plus_curated"
        else:
            pool = curated_nearby
            source = "curated_directory"
    elif requested_city:
        geocoded = await _forward_geocode(requested_city)
        if geocoded:
            center_lat, center_lon, location_label = geocoded
            city_short = location_label.split(",")[0]
            osm_items = await _fetch_live_osm_hospitals(
                center_lat, center_lon, city_short, dept_key
            )
            if osm_items:
                pool = osm_items
                source = "live_osm"
            else:
                pool = []
                source = "live_osm"
        else:
            center_lat, center_lon, location_label = CITY_CENTERS["nashik"]
            pool = [h for h in HOSPITAL_DIRECTORY if h["city"] == "Nashik"]
            source = "curated_directory"
    else:
        center_lat, center_lon, location_label = CITY_CENTERS["nashik"]
        curated_nearby = [h for h in HOSPITAL_DIRECTORY if h["city"] == "Nashik"]
        osm_items = await _fetch_live_osm_hospitals(
            center_lat, center_lon, "Nashik", dept_key
        )
        if osm_items:
            pool = _merge_curated_and_osm(curated_nearby, osm_items)
            source = "live_osm_plus_curated"
        else:
            pool = curated_nearby
            source = "curated_directory"

    # Rank hospitals by real proximity + specialty fit + insurance fit
    scored: list[tuple[float, float, dict[str, Any]]] = []
    for h in pool:
        dist = _haversine_km(center_lat, center_lon, h["lat"], h["lon"])
        score = 0.0
        if dept_key in h["specialties"]:
            score += 36.0
        if req.scheme == "PM_JAY" and h["pmjay"]:
            score += 26.0
        elif req.scheme == "CGHS" and h["cghs"]:
            score += 22.0
        if urgency == "urgent" and h["emergency"]:
            score += 20.0
        if h["nabh"]:
            score += 6.0
        score += h["rating"] * 2.5 - dist * 2.4
        scored.append((score, dist, h))

    scored.sort(key=lambda x: x[0], reverse=True)
    top_items = scored[:10]

    recommendations: list[HospitalRecommendation] = []
    for idx, (_, dist_km, h) in enumerate(top_items):
        eta = max(4, round(dist_km * 3.1 + 4))
        matched_here = dept_key in h["specialties"]

        reasons_en = []
        reasons_hi = []
        if matched_here:
            reasons_en.append(f"Dedicated {rule['en']} desk")
            reasons_hi.append(f"{rule['hi']} की समर्पित सुविधा")
        if req.scheme == "PM_JAY" and h["pmjay"]:
            reasons_en.append("Ayushman Bharat cashless empaneled")
            reasons_hi.append("आयुष्मान भारत कैशलेस सुविधा उपलब्ध")
        elif req.scheme == "CGHS" and h["cghs"]:
            reasons_en.append("CGHS empaneled tariff")
            reasons_hi.append("CGHS मानक दरों पर उपलब्ध")
        if urgency == "urgent" and h["emergency"]:
            reasons_en.append("24x7 emergency triage")
            reasons_hi.append("24x7 इमरजेंसी सेवा")
        if h["type"] == "Government / Teaching":
            reasons_en.append("Lowest subsidized govt pricing")
            reasons_hi.append("सरकारी दरों पर सबसे किफायती इलाज")
        if not reasons_en:
            reasons_en.append("Nearby verified hospital")
            reasons_hi.append("नजदीकी प्रमाणित अस्पताल")

        recommendations.append(
            HospitalRecommendation(
                id=h["id"],
                name=h["name"],
                area=h["area"],
                city=h["city"],
                latitude=h["lat"],
                longitude=h["lon"],
                distance_km=round(dist_km, 1),
                eta_minutes=eta,
                rating=h["rating"],
                hospital_type=h["type"],
                matched_department=rule["en"] if matched_here else "General & Emergency Care",
                matched_department_hi=rule["hi"] if matched_here else "सामान्य एवं इमरजेंसी देखभाल",
                specialties=h["specialties"],
                pmjay_empaneled=bool(h["pmjay"]),
                cghs_empaneled=bool(h["cghs"]),
                emergency_24x7=bool(h["emergency"]),
                nabh_accredited=bool(h["nabh"]),
                phone=h["phone"],
                address=h["address"],
                why_recommended=" · ".join(reasons_en[:3]),
                why_recommended_hi=" · ".join(reasons_hi[:3]),
                costs=_build_costs(rule, h["type"], bool(h["pmjay"]), bool(h["cghs"])),
                map_x=50.0,
                map_y=50.0,
                theme_color=THEME_PALETTE[idx % len(THEME_PALETTE)],
            )
        )

    summary_en, summary_hi, questions, powered_by = await guidance_task
    profile_notes = _build_profile_notes(med, user, req.lang)

    return HospitalRecommendResponse(
        location_label=location_label,
        center_lat=center_lat,
        center_lon=center_lon,
        recommended_department=rule["en"],
        recommended_department_hi=rule["hi"],
        urgency=urgency,
        triage_summary=summary_en,
        triage_summary_hi=summary_hi,
        profile_notes=profile_notes,
        questions_for_doctor=questions,
        hospitals=recommendations,
        powered_by=powered_by,  # type: ignore[arg-type]
        source=source,  # type: ignore[arg-type]
    )
