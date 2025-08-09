
const express = require('express');
const cors = require('cors');
const apiRoutes = require('./routes/api.js');
const cron = require('node-cron');
const mysql = require('mysql2/promise');
const fs = require('fs').promises;
const path = require('path');

const app = express();

// Database connection configuration
const dbConfig = {
  host: 'localhost',
  user: 'root', // Replace with your MySQL username
  password: '', // Replace with your MySQL password
  database: 'abb'
};

// Function to upload JSON data to sensor_data table
async function uploadJsonData() {
  try {
    // Read JSON file from root folder
    const jsonFilePath = path.join(__dirname, 'value.json');
    const rawData = await fs.readFile(jsonFilePath, 'utf8');
    const data = JSON.parse(rawData);

    if (!Array.isArray(data) || data.length === 0) {
      console.log('No data found in JSON file or invalid format');
      return;
    }

    // Create database connection
    const connection = await mysql.createConnection(dbConfig);
    console.log('Connected to MySQL database for data upload');

    // Prepare insert query
    const query = `
      INSERT INTO sensor_data (
        asset_id, timestamp, temperature_celsius, current_amperes,
        vibration_level, rpm, air_pressure_bar, health_status, last_updated
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    // Insert each record
    for (const record of data) {
      await connection.execute(query, [
        record.asset_id || null,
        record.timestamp || null,
        record.temperature_celsius || null,
        record.current_amperes || null,
        record.vibration_level || null,
        record.rpm || null,
        record.air_pressure_bar || null,
        record.health_status || null,
        record.last_updated || null
      ]);
    }

    console.log(`Successfully uploaded ${data.length} records to sensor_data table`);

    // Close connection
    await connection.end();
  } catch (error) {
    console.error('Error uploading JSON data:', error.message);
  }
}

app.use(cors());
app.use(express.json());
app.use('/api', apiRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);

  // Schedule JSON data upload at 4:00 PM IST on August 1, 2025
  cron.schedule('0 16 1 8 *', () => {
    console.log('Starting JSON data upload at 4:00 PM IST');
    uploadJsonData();
  }, {
    scheduled: true,
    timezone: 'Asia/Kolkata'
  });
});
