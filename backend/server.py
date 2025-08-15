from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime
import base64
import asyncio
from emergentintegrations.llm.chat import LlmChat, UserMessage, FileContentWithMimeType
import tempfile
import shutil


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI(title="TB Skin Test Analysis API", description="AI-powered tuberculosis diagnosis through skin induration measurement")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Get Emergent LLM key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')
if not EMERGENT_LLM_KEY:
    raise ValueError("EMERGENT_LLM_KEY not found in environment variables")

# Define Models
class Patient(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    age: int
    contact: Optional[str] = None
    medical_history: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class PatientCreate(BaseModel):
    name: str
    age: int
    contact: Optional[str] = None
    medical_history: Optional[str] = None

class TBTestResult(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    patient_id: str
    image_base64: str
    analysis_result: dict
    induration_size_mm: Optional[float] = None
    erythema_assessment: Optional[str] = None
    interpretation: Optional[str] = None
    risk_factors: Optional[List[str]] = None
    recommendations: Optional[List[str]] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class TBTestCreate(BaseModel):
    patient_id: str
    image_base64: str

class AnalysisResponse(BaseModel):
    test_id: str
    patient_id: str
    induration_size_mm: Optional[float]
    erythema_assessment: str
    interpretation: str
    risk_factors: List[str]
    recommendations: List[str]
    medical_disclaimer: str
    confidence_level: str
    created_at: datetime

# AI Analysis System Prompt
TB_ANALYSIS_PROMPT = """You are a medical AI assistant specialized in analyzing tuberculosis skin test (TST) results. 

Analyze the provided skin test image and provide a detailed assessment including:

1. INDURATION MEASUREMENT: Measure the size of induration (hard, swollen area) in millimeters. Look for raised, firm area around injection site.

2. ERYTHEMA ASSESSMENT: Evaluate redness around the injection site. Describe color, extent, and characteristics.

3. VISUAL ANALYSIS: Provide complete visual analysis of the skin test site including:
   - Injection site appearance
   - Skin texture changes
   - Any unusual features or reactions

4. MEDICAL INTERPRETATION: Based on standard medical guidelines:
   - TST results interpretation (positive/negative/indeterminate)
   - Risk assessment considerations
   - Clinical significance

5. RECOMMENDATIONS: Provide appropriate medical recommendations based on the results.

Please respond in the following JSON format:
{
    "induration_size_mm": [number or null],
    "erythema_assessment": "[description]",
    "visual_analysis": "[detailed description]",
    "interpretation": "[medical interpretation]",
    "risk_factors": ["factor1", "factor2"],
    "recommendations": ["rec1", "rec2"],
    "confidence_level": "[high/medium/low]",
    "technical_notes": "[any technical observations]"
}

IMPORTANT: This is for basic measurement assistance only. Always emphasize that professional medical consultation is required for final diagnosis and treatment decisions."""

async def analyze_tb_skin_test(image_base64: str) -> dict:
    """Analyze TB skin test image using AI vision"""
    try:
        # Create temp file for image
        image_data = base64.b64decode(image_base64)
        with tempfile.NamedTemporaryFile(delete=False, suffix='.jpg') as temp_file:
            temp_file.write(image_data)
            temp_file_path = temp_file.name

        try:
            # Initialize LLM chat
            chat = LlmChat(
                api_key=EMERGENT_LLM_KEY,
                session_id=f"tb_analysis_{uuid.uuid4()}",
                system_message=TB_ANALYSIS_PROMPT
            ).with_model("openai", "gpt-4o")

            # Create image file content
            image_file = FileContentWithMimeType(
                file_path=temp_file_path,
                mime_type="image/jpeg"
            )

            # Create user message with image
            user_message = UserMessage(
                text="Please analyze this tuberculosis skin test image according to the guidelines provided.",
                file_contents=[image_file]
            )

            # Get AI response
            response = await chat.send_message(user_message)
            
            # Parse AI response (assuming it returns JSON)
            import json
            try:
                result = json.loads(response)
            except json.JSONDecodeError:
                # If not JSON, create structured response from text
                result = {
                    "induration_size_mm": None,
                    "erythema_assessment": "Unable to determine from analysis",
                    "visual_analysis": response[:500],
                    "interpretation": "Analysis completed but requires professional review",
                    "risk_factors": ["Professional evaluation needed"],
                    "recommendations": ["Consult healthcare provider for interpretation"],
                    "confidence_level": "low",
                    "technical_notes": "AI analysis may require human verification"
                }
            
            return result

        finally:
            # Clean up temp file
            os.unlink(temp_file_path)

    except Exception as e:
        logging.error(f"TB analysis error: {str(e)}")
        return {
            "induration_size_mm": None,
            "erythema_assessment": "Analysis failed",
            "visual_analysis": f"Error during analysis: {str(e)}",
            "interpretation": "Unable to complete analysis",
            "risk_factors": ["Technical error occurred"],
            "recommendations": ["Please try again or consult healthcare provider"],
            "confidence_level": "low",
            "technical_notes": f"Error: {str(e)}"
        }

# API Routes
@api_router.get("/")
async def root():
    return {"message": "TB Skin Test Analysis API", "status": "active"}

@api_router.post("/patients", response_model=Patient)
async def create_patient(patient_data: PatientCreate):
    """Create a new patient record"""
    patient = Patient(**patient_data.dict())
    await db.patients.insert_one(patient.dict())
    return patient

@api_router.get("/patients", response_model=List[Patient])
async def get_patients():
    """Get all patients"""
    patients = await db.patients.find().to_list(1000)
    return [Patient(**patient) for patient in patients]

@api_router.get("/patients/{patient_id}", response_model=Patient)
async def get_patient(patient_id: str):
    """Get specific patient"""
    patient = await db.patients.find_one({"id": patient_id})
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    return Patient(**patient)

@api_router.post("/analyze", response_model=AnalysisResponse)
async def analyze_tb_test(test_data: TBTestCreate):
    """Analyze TB skin test image"""
    try:
        # Verify patient exists
        patient = await db.patients.find_one({"id": test_data.patient_id})
        if not patient:
            raise HTTPException(status_code=404, detail="Patient not found")

        # Perform AI analysis
        analysis_result = await analyze_tb_skin_test(test_data.image_base64)

        # Create test result record
        tb_result = TBTestResult(
            patient_id=test_data.patient_id,
            image_base64=test_data.image_base64,
            analysis_result=analysis_result,
            induration_size_mm=analysis_result.get("induration_size_mm"),
            erythema_assessment=analysis_result.get("erythema_assessment", ""),
            interpretation=analysis_result.get("interpretation", ""),
            risk_factors=analysis_result.get("risk_factors", []),
            recommendations=analysis_result.get("recommendations", [])
        )

        # Save to database
        await db.tb_results.insert_one(tb_result.dict())

        # Return response
        return AnalysisResponse(
            test_id=tb_result.id,
            patient_id=tb_result.patient_id,
            induration_size_mm=tb_result.induration_size_mm,
            erythema_assessment=tb_result.erythema_assessment or "Assessment completed",
            interpretation=tb_result.interpretation or "Professional review recommended",
            risk_factors=tb_result.risk_factors or [],
            recommendations=tb_result.recommendations or ["Consult healthcare provider"],
            medical_disclaimer="This analysis is for basic measurement assistance only. Professional medical consultation is required for final diagnosis and treatment decisions. This tool does not replace professional medical judgment.",
            confidence_level=analysis_result.get("confidence_level", "medium"),
            created_at=tb_result.created_at
        )

    except Exception as e:
        logging.error(f"Analysis error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")

@api_router.get("/patients/{patient_id}/history", response_model=List[AnalysisResponse])
async def get_patient_history(patient_id: str):
    """Get patient's TB test history"""
    results = await db.tb_results.find({"patient_id": patient_id}).to_list(100)
    
    history = []
    for result in results:
        tb_result = TBTestResult(**result)
        history.append(AnalysisResponse(
            test_id=tb_result.id,
            patient_id=tb_result.patient_id,
            induration_size_mm=tb_result.induration_size_mm,
            erythema_assessment=tb_result.erythema_assessment or "Assessment completed",
            interpretation=tb_result.interpretation or "Professional review recommended",
            risk_factors=tb_result.risk_factors or [],
            recommendations=tb_result.recommendations or [],
            medical_disclaimer="This analysis is for basic measurement assistance only.",
            confidence_level=tb_result.analysis_result.get("confidence_level", "medium"),
            created_at=tb_result.created_at
        ))
    
    return history

@api_router.get("/results/{test_id}")
async def get_test_result(test_id: str):
    """Get specific test result with image"""
    result = await db.tb_results.find_one({"id": test_id})
    if not result:
        raise HTTPException(status_code=404, detail="Test result not found")
    
    return {
        "test_result": TBTestResult(**result),
        "image_base64": result["image_base64"]
    }

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()