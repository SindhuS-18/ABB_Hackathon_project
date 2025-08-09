
import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';
import axios from 'axios';
import MachineCard from './components/MachineCard';
import MachineDetails from './components/MachineDetails';
import Login from './components/Login';

const App = () => {
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userRole, setUserRole] = useState(null);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    const validTypes = [
      'application/json',
      'text/csv',
      'text/plain',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
    ];
    if (selectedFile && !validTypes.includes(selectedFile.type)) {
      setFileError('Please select a JSON, CSV, TXT, or Excel file');
      setFile(null);
      return;
    }
    setFile(selectedFile);
    setFileError('');
    setSuccessMessage('');
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setFileError('Please select a file to upload');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    try {
      const response = await axios.post('http://localhost:3000/api/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSuccessMessage(response.data.message || 'File uploaded successfully');
      setFileError('');
      setFile(null);
      document.getElementById('fileInput').value = '';
    } catch (error) {
      setFileError('Error processing file: ' + (error.response?.data?.error || error.message));
      setSuccessMessage('');
    }
  };

  const handleLogin = async (username, password) => {
    try {
      const response = await axios.post('http://localhost:3000/api/login', {
        username,
        password,
      });
      const { user } = response.data;
      setIsAuthenticated(true);
      setUserRole(user.role);
    } catch (error) {
      throw new Error(error.response?.data?.error || 'Login failed');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setUserRole(null);
  };

  return (
    <Router>
      <div className="container mx-auto p-4 bg-gray-100 min-h-screen">
        <header className="mb-8">
          <h1 className="text-4xl font-extrabold text-center text-blue-600">
            Workshop-Watch Dashboard
          </h1>
          {isAuthenticated && (
            <button
              onClick={handleLogout}
              className="absolute top-4 right-4 bg-red-500 text-white py-2 px-4 rounded-lg hover:bg-red-600"
            >
              Logout
            </button>
          )}
        </header>
        <Routes>
          <Route
            path="/login"
            element={
              isAuthenticated ? (
                <Navigate to="/" replace />
              ) : (
                <Login onLogin={handleLogin} />
              )
            }
          />
          <Route
            path="/"
            element={
              isAuthenticated ? (
                <div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                    {['3D Printer', 'CNC Mill', 'Air Compressor'].map((machine) => (
                      <Link key={machine} to={`/machine/${machine}`}>
                        <MachineCard machine={machine} />
                      </Link>
                    ))}
                  </div>
                  {userRole === 'admin' && (
                    <div className="mt-8 max-w-md mx-auto">
                      <form onSubmit={handleFileUpload}>
                        <label className="block text-lg font-medium mb-2">
                          Upload Sensor Data (JSON, Excel, CSV, TXT):
                        </label>
                        <input
                          id="fileInput"
                          type="file"
                          accept=".json,.xlsx,.xls,.csv,.txt"
                          onChange={handleFileChange}
                          className="block w-full border border-gray-300 p-2 rounded-lg file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-blue-500 file:text-white hover:file:bg-blue-600"
                        />
                        <button
                          type="submit"
                          className="mt-4 w-full bg-blue-500 text-white py-2 px-4 rounded-lg hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed"
                          disabled={!file}
                        >
                          Upload File
                        </button>
                      </form>
                      {fileError && <p className="text-red-500 mt-2">{fileError}</p>}
                      {successMessage && <p className="text-green-500 mt-2">{successMessage}</p>}
                    </div>
                  )}
                </div>
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/machine/:machineName"
            element={
              isAuthenticated ? <MachineDetails /> : <Navigate to="/login" replace />
            }
          />
        </Routes>
      </div>
    </Router>
  );
};

export default App;
