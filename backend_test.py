import requests
import sys
import json
import base64
from datetime import datetime
import uuid

class TBAnalyzerAPITester:
    def __init__(self, base_url="https://induration-detect.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.tests_run = 0
        self.tests_passed = 0
        self.created_patients = []
        self.created_tests = []

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}" if endpoint else self.base_url
        headers = {'Content-Type': 'application/json'} if not files else {}

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers)
            elif method == 'POST':
                if files:
                    response = requests.post(url, files=files)
                else:
                    response = requests.post(url, json=data, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {error_data}")
                except:
                    print(f"   Error: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_health_check(self):
        """Test basic health check endpoint"""
        success, response = self.run_test(
            "Health Check",
            "GET",
            "",
            200
        )
        return success

    def test_create_patient(self, name, age, contact=None, medical_history=None):
        """Test patient creation"""
        patient_data = {
            "name": name,
            "age": age
        }
        if contact:
            patient_data["contact"] = contact
        if medical_history:
            patient_data["medical_history"] = medical_history

        success, response = self.run_test(
            f"Create Patient - {name}",
            "POST",
            "patients",
            200,
            data=patient_data
        )
        
        if success and 'id' in response:
            self.created_patients.append(response)
            return response['id']
        return None

    def test_get_patients(self):
        """Test getting all patients"""
        success, response = self.run_test(
            "Get All Patients",
            "GET",
            "patients",
            200
        )
        return success, response

    def test_get_patient(self, patient_id):
        """Test getting specific patient"""
        success, response = self.run_test(
            f"Get Patient {patient_id}",
            "GET",
            f"patients/{patient_id}",
            200
        )
        return success, response

    def test_get_patient_history(self, patient_id):
        """Test getting patient history"""
        success, response = self.run_test(
            f"Get Patient History {patient_id}",
            "GET",
            f"patients/{patient_id}/history",
            200
        )
        return success, response

    def create_test_image_base64(self):
        """Create a simple test image in base64 format"""
        # Create a simple 100x100 red square image
        from PIL import Image
        import io
        
        try:
            # Create a simple test image
            img = Image.new('RGB', (100, 100), color='red')
            buffer = io.BytesIO()
            img.save(buffer, format='JPEG')
            img_data = buffer.getvalue()
            return base64.b64encode(img_data).decode('utf-8')
        except ImportError:
            # If PIL is not available, create a minimal base64 string
            # This is a minimal JPEG header + data
            minimal_jpeg = b'\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00H\x00H\x00\x00\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a\x1f\x1e\x1d\x1a\x1c\x1c $.\' ",#\x1c\x1c(7),01444\x1f\'9=82<.342\xff\xc0\x00\x11\x08\x00d\x00d\x01\x01\x11\x00\x02\x11\x01\x03\x11\x01\xff\xc4\x00\x14\x00\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x08\xff\xc4\x00\x14\x10\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\xff\xda\x00\x0c\x03\x01\x00\x02\x11\x03\x11\x00\x3f\x00\xaa\xff\xd9'
            return base64.b64encode(minimal_jpeg).decode('utf-8')

    def test_analyze_image(self, patient_id):
        """Test image analysis endpoint"""
        test_image_base64 = self.create_test_image_base64()
        
        analysis_data = {
            "patient_id": patient_id,
            "image_base64": test_image_base64
        }

        success, response = self.run_test(
            f"Analyze TB Test Image for Patient {patient_id}",
            "POST",
            "analyze",
            200,
            data=analysis_data
        )
        
        if success and 'test_id' in response:
            self.created_tests.append(response)
            return response['test_id']
        return None

    def test_get_test_result(self, test_id):
        """Test getting specific test result"""
        success, response = self.run_test(
            f"Get Test Result {test_id}",
            "GET",
            f"results/{test_id}",
            200
        )
        return success, response

    def test_invalid_endpoints(self):
        """Test error handling for invalid requests"""
        print("\n🔍 Testing Error Handling...")
        
        # Test non-existent patient
        self.run_test(
            "Get Non-existent Patient",
            "GET",
            "patients/non-existent-id",
            404
        )
        
        # Test invalid patient creation
        self.run_test(
            "Create Invalid Patient (missing name)",
            "POST",
            "patients",
            422,
            data={"age": 25}
        )
        
        # Test analysis without patient
        self.run_test(
            "Analyze without Patient",
            "POST",
            "analyze",
            404,
            data={
                "patient_id": "non-existent-id",
                "image_base64": "fake-base64"
            }
        )

def main():
    print("🏥 TB Skin Test Analyzer API Testing")
    print("=" * 50)
    
    tester = TBAnalyzerAPITester()
    
    # Test 1: Health Check
    print("\n📋 Phase 1: Basic API Health Check")
    if not tester.test_health_check():
        print("❌ Health check failed, stopping tests")
        return 1

    # Test 2: Patient Management
    print("\n📋 Phase 2: Patient Management")
    
    # Create test patients
    patient1_id = tester.test_create_patient(
        "John Doe", 
        35, 
        "john.doe@email.com", 
        "No significant medical history"
    )
    
    patient2_id = tester.test_create_patient(
        "Jane Smith", 
        28, 
        "+1-555-0123"
    )
    
    if not patient1_id or not patient2_id:
        print("❌ Patient creation failed, stopping tests")
        return 1

    # Test getting all patients
    success, patients = tester.test_get_patients()
    if success:
        print(f"   Found {len(patients)} patients in database")

    # Test getting specific patients
    tester.test_get_patient(patient1_id)
    tester.test_get_patient(patient2_id)

    # Test 3: Image Analysis
    print("\n📋 Phase 3: TB Test Analysis")
    
    test1_id = tester.test_analyze_image(patient1_id)
    test2_id = tester.test_analyze_image(patient2_id)
    
    if test1_id:
        print(f"   Created test analysis: {test1_id}")
    if test2_id:
        print(f"   Created test analysis: {test2_id}")

    # Test 4: History and Results
    print("\n📋 Phase 4: History and Results")
    
    # Test patient history
    tester.test_get_patient_history(patient1_id)
    tester.test_get_patient_history(patient2_id)
    
    # Test getting specific results
    if test1_id:
        tester.test_get_test_result(test1_id)
    if test2_id:
        tester.test_get_test_result(test2_id)

    # Test 5: Error Handling
    print("\n📋 Phase 5: Error Handling")
    tester.test_invalid_endpoints()

    # Print final results
    print("\n" + "=" * 50)
    print(f"📊 Final Results: {tester.tests_passed}/{tester.tests_run} tests passed")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
        return 0
    else:
        print(f"⚠️  {tester.tests_run - tester.tests_passed} tests failed")
        return 1

if __name__ == "__main__":
    sys.exit(main())