import React, { useState, useRef, useCallback } from 'react';
import axios from 'axios';
import { Card, CardHeader, CardTitle, CardContent } from './components/ui/card';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { Textarea } from './components/ui/textarea';
import { Alert, AlertDescription } from './components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Badge } from './components/ui/badge';
import { Separator } from './components/ui/separator';
import { Camera, Upload, User, History, AlertTriangle, CheckCircle, Info } from 'lucide-react';
import './App.css';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

function App() {
  const [activeTab, setActiveTab] = useState('capture');
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [capturedImage, setCapturedImage] = useState(null);
  const [patientHistory, setPatientHistory] = useState([]);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);

  // Patient form state
  const [patientForm, setPatientForm] = useState({
    name: '',
    age: '',
    contact: '',
    medical_history: ''
  });

  // Start camera
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'environment' // Use back camera on mobile
        } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraActive(true);
      }
    } catch (err) {
      setError('Camera access denied. Please check permissions and try again.');
      console.error('Camera error:', err);
    }
  }, []);

  // Stop camera
  const stopCamera = useCallback(() => {
    if (videoRef.current?.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  // Capture photo
  const capturePhoto = useCallback(() => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0);
      
      const imageData = canvas.toDataURL('image/jpeg', 0.8);
      setCapturedImage(imageData);
      stopCamera();
    }
  }, [stopCamera]);

  // Handle file upload
  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setCapturedImage(e.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Create patient
  const createPatient = async () => {
    try {
      setLoading(true);
      setError('');
      
      const response = await axios.post(`${BACKEND_URL}/api/patients`, {
        name: patientForm.name,
        age: parseInt(patientForm.age),
        contact: patientForm.contact,
        medical_history: patientForm.medical_history
      });
      
      setPatients([...patients, response.data]);
      setPatientForm({ name: '', age: '', contact: '', medical_history: '' });
      setActiveTab('capture');
    } catch (err) {
      setError('Failed to create patient: ' + (err.response?.data?.detail || err.message));
    } finally {
      setLoading(false);
    }
  };

  // Load patients
  const loadPatients = async () => {
    try {
      const response = await axios.get(`${BACKEND_URL}/api/patients`);
      setPatients(response.data);
    } catch (err) {
      console.error('Failed to load patients:', err);
    }
  };

  // Analyze image
  const analyzeImage = async () => {
    if (!capturedImage || !selectedPatient) {
      setError('Please select a patient and capture/upload an image first.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      
      // Convert base64 to clean format
      const base64Data = capturedImage.split(',')[1];
      
      const response = await axios.post(`${BACKEND_URL}/api/analyze`, {
        patient_id: selectedPatient.id,
        image_base64: base64Data
      });
      
      setAnalysisResult(response.data);
      setActiveTab('results');
    } catch (err) {
      setError('Analysis failed: ' + (err.response?.data?.detail || err.message));
    } finally {
      setLoading(false);
    }
  };

  // Load patient history
  const loadPatientHistory = async (patientId) => {
    try {
      const response = await axios.get(`${BACKEND_URL}/api/patients/${patientId}/history`);
      setPatientHistory(response.data);
    } catch (err) {
      console.error('Failed to load patient history:', err);
    }
  };

  // Initialize
  React.useEffect(() => {
    loadPatients();
  }, []);

  // Load history when patient is selected
  React.useEffect(() => {
    if (selectedPatient) {
      loadPatientHistory(selectedPatient.id);
    }
  }, [selectedPatient]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-green-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
              <CheckCircle className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">TB Skin Test Analyzer</h1>
              <p className="text-sm text-gray-600">AI-powered tuberculosis diagnosis through skin induration measurement</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <Alert className="mb-6 border-red-200 bg-red-50">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <AlertDescription className="text-red-800">{error}</AlertDescription>
          </Alert>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-4 bg-white border border-gray-200 rounded-lg p-1">
            <TabsTrigger value="patient" className="flex items-center space-x-2">
              <User className="w-4 h-4" />
              <span>Patient</span>
            </TabsTrigger>
            <TabsTrigger value="capture" className="flex items-center space-x-2">
              <Camera className="w-4 h-4" />
              <span>Capture</span>
            </TabsTrigger>
            <TabsTrigger value="results" className="flex items-center space-x-2">
              <CheckCircle className="w-4 h-4" />
              <span>Results</span>
            </TabsTrigger>
            <TabsTrigger value="history" className="flex items-center space-x-2">
              <History className="w-4 h-4" />
              <span>History</span>
            </TabsTrigger>
          </TabsList>

          {/* Patient Tab */}
          <TabsContent value="patient">
            <div className="grid md:grid-cols-2 gap-6">
              <Card className="bg-white shadow-lg border-0">
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <User className="w-5 h-5 text-blue-600" />
                    <span>Add New Patient</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="name">Full Name *</Label>
                    <Input
                      id="name"
                      value={patientForm.name}
                      onChange={(e) => setPatientForm({...patientForm, name: e.target.value})}
                      placeholder="Enter patient's full name"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="age">Age *</Label>
                    <Input
                      id="age"
                      type="number"
                      value={patientForm.age}
                      onChange={(e) => setPatientForm({...patientForm, age: e.target.value})}
                      placeholder="Enter age"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="contact">Contact</Label>
                    <Input
                      id="contact"
                      value={patientForm.contact}
                      onChange={(e) => setPatientForm({...patientForm, contact: e.target.value})}
                      placeholder="Phone or email"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="medical_history">Medical History</Label>
                    <Textarea
                      id="medical_history"
                      value={patientForm.medical_history}
                      onChange={(e) => setPatientForm({...patientForm, medical_history: e.target.value})}
                      placeholder="Relevant medical history"
                      className="mt-1"
                      rows="3"
                    />
                  </div>
                  <Button 
                    onClick={createPatient}
                    disabled={loading || !patientForm.name || !patientForm.age}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    {loading ? 'Creating...' : 'Create Patient Record'}
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-white shadow-lg border-0">
                <CardHeader>
                  <CardTitle>Select Patient for Analysis</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {patients.map((patient) => (
                      <div
                        key={patient.id}
                        className={`p-3 border rounded-lg cursor-pointer transition-all ${
                          selectedPatient?.id === patient.id
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                        onClick={() => setSelectedPatient(patient)}
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className="font-medium text-gray-900">{patient.name}</h3>
                            <p className="text-sm text-gray-600">Age: {patient.age}</p>
                            {patient.contact && (
                              <p className="text-sm text-gray-600">{patient.contact}</p>
                            )}
                          </div>
                          {selectedPatient?.id === patient.id && (
                            <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                              Selected
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                    {patients.length === 0 && (
                      <p className="text-gray-500 text-center py-4">No patients found. Create a new patient first.</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Capture Tab */}
          <TabsContent value="capture">
            <Card className="bg-white shadow-lg border-0">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Camera className="w-5 h-5 text-blue-600" />
                  <span>Capture TB Skin Test Image</span>
                </CardTitle>
                {selectedPatient && (
                  <p className="text-sm text-gray-600">
                    Patient: <span className="font-medium">{selectedPatient.name}</span>
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-6">
                {!selectedPatient && (
                  <Alert className="border-amber-200 bg-amber-50">
                    <Info className="h-4 w-4 text-amber-600" />
                    <AlertDescription className="text-amber-800">
                      Please select a patient from the Patient tab before capturing an image.
                    </AlertDescription>
                  </Alert>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Camera Section */}
                  <div className="space-y-4">
                    <h3 className="text-lg font-medium">Camera Capture</h3>
                    <div className="relative bg-gray-100 rounded-lg overflow-hidden" style={{aspectRatio: '16/9'}}>
                      {cameraActive ? (
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : capturedImage ? (
                        <img
                          src={capturedImage}
                          alt="Captured"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400">
                          <Camera className="w-16 h-16" />
                        </div>
                      )}
                    </div>
                    <div className="flex space-x-2">
                      {!cameraActive ? (
                        <Button onClick={startCamera} className="flex-1 bg-blue-600 hover:bg-blue-700">
                          <Camera className="w-4 h-4 mr-2" />
                          Start Camera
                        </Button>
                      ) : (
                        <>
                          <Button onClick={capturePhoto} className="flex-1 bg-green-600 hover:bg-green-700">
                            Capture Photo
                          </Button>
                          <Button onClick={stopCamera} variant="outline" className="flex-1">
                            Stop Camera
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Upload Section */}
                  <div className="space-y-4">
                    <h3 className="text-lg font-medium">Upload Image</h3>
                    <div 
                      className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-gray-400 transition-colors"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">Click to upload TB skin test image</p>
                      <p className="text-sm text-gray-500 mt-2">JPG, PNG up to 10MB</p>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </div>
                </div>

                {capturedImage && (
                  <div className="space-y-4">
                    <Separator />
                    <div className="flex justify-between items-center">
                      <h3 className="text-lg font-medium">Ready for Analysis</h3>
                      <div className="space-x-2">
                        <Button 
                          onClick={() => setCapturedImage(null)} 
                          variant="outline"
                        >
                          Retake
                        </Button>
                        <Button 
                          onClick={analyzeImage}
                          disabled={loading || !selectedPatient}
                          className="bg-green-600 hover:bg-green-700"
                        >
                          {loading ? 'Analyzing...' : 'Analyze Image'}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                <canvas ref={canvasRef} className="hidden" />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Results Tab */}
          <TabsContent value="results">
            {analysisResult ? (
              <div className="grid gap-6">
                <Card className="bg-white shadow-lg border-0">
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <span>Analysis Results</span>
                    </CardTitle>
                    <p className="text-sm text-gray-600">
                      Patient: {selectedPatient?.name} | {new Date(analysisResult.created_at).toLocaleString()}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Key Measurements */}
                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900">Measurements</h3>
                        <div className="space-y-3">
                          <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                            <span className="font-medium">Induration Size:</span>
                            <span className="text-lg font-bold text-blue-600">
                              {analysisResult.induration_size_mm ? `${analysisResult.induration_size_mm} mm` : 'Not measured'}
                            </span>
                          </div>
                          <div className="p-3 bg-gray-50 rounded-lg">
                            <span className="font-medium block mb-1">Erythema Assessment:</span>
                            <span className="text-gray-800">{analysisResult.erythema_assessment}</span>
                          </div>
                          <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                            <span className="font-medium">Confidence Level:</span>
                            <Badge variant={analysisResult.confidence_level === 'high' ? 'default' : 'secondary'}>
                              {analysisResult.confidence_level}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900">Interpretation</h3>
                        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                          <p className="text-gray-800">{analysisResult.interpretation}</p>
                        </div>
                      </div>
                    </div>

                    {/* Risk Factors */}
                    {analysisResult.risk_factors.length > 0 && (
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900 mb-3">Risk Factors</h3>
                        <div className="flex flex-wrap gap-2">
                          {analysisResult.risk_factors.map((factor, index) => (
                            <Badge key={index} variant="outline" className="border-orange-300 text-orange-800">
                              {factor}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Recommendations */}
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-3">Recommendations</h3>
                      <ul className="space-y-2">
                        {analysisResult.recommendations.map((rec, index) => (
                          <li key={index} className="flex items-start space-x-2">
                            <CheckCircle className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                            <span className="text-gray-800">{rec}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Medical Disclaimer */}
                    <Alert className="border-amber-300 bg-amber-50">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      <AlertDescription className="text-amber-800">
                        <strong>Medical Disclaimer:</strong> {analysisResult.medical_disclaimer}
                      </AlertDescription>
                    </Alert>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card className="bg-white shadow-lg border-0">
                <CardContent className="text-center py-12">
                  <CheckCircle className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Analysis Results</h3>
                  <p className="text-gray-600">Capture and analyze an image to see results here.</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* History Tab */}
          <TabsContent value="history">
            <Card className="bg-white shadow-lg border-0">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <History className="w-5 h-5 text-blue-600" />
                  <span>Patient History</span>
                </CardTitle>
                {selectedPatient && (
                  <p className="text-sm text-gray-600">
                    Showing history for: <span className="font-medium">{selectedPatient.name}</span>
                  </p>
                )}
              </CardHeader>
              <CardContent>
                {selectedPatient ? (
                  patientHistory.length > 0 ? (
                    <div className="space-y-4">
                      {patientHistory.map((result, index) => (
                        <div key={result.test_id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                          <div className="flex justify-between items-start mb-3">
                            <h3 className="font-medium text-gray-900">
                              Test #{patientHistory.length - index}
                            </h3>
                            <span className="text-sm text-gray-500">
                              {new Date(result.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <div className="grid md:grid-cols-3 gap-4 text-sm">
                            <div>
                              <span className="font-medium text-gray-700">Induration:</span>
                              <p className="text-gray-600">
                                {result.induration_size_mm ? `${result.induration_size_mm} mm` : 'Not measured'}
                              </p>
                            </div>
                            <div>
                              <span className="font-medium text-gray-700">Confidence:</span>
                              <p className="text-gray-600">{result.confidence_level}</p>
                            </div>
                            <div>
                              <span className="font-medium text-gray-700">Interpretation:</span>
                              <p className="text-gray-600">{result.interpretation}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <History className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                      <h3 className="text-lg font-medium text-gray-900 mb-2">No Test History</h3>
                      <p className="text-gray-600">No previous TB skin tests found for this patient.</p>
                    </div>
                  )
                ) : (
                  <div className="text-center py-8">
                    <User className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">Select a Patient</h3>
                    <p className="text-gray-600">Choose a patient to view their test history.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      {/* Footer */}
      <footer className="bg-gray-50 border-t border-gray-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="text-center">
            <p className="text-sm text-gray-600">
              TB Skin Test Analyzer - AI-powered medical image analysis for tuberculosis screening
            </p>
            <p className="text-xs text-gray-500 mt-1">
              This tool is for basic measurement assistance only. Professional medical consultation is required.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;