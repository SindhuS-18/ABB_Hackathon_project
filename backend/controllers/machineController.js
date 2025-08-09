const pool = require('../config/database.js');
const nodemailer = require('nodemailer');

const ATTRIBUTES = {
  1: ['temperature_celsius', 'current_amperes'], // 3D Printer
  2: ['temperature_celsius', 'current_amperes', 'vibration_level', 'rpm', 'air_pressure_bar'], // CNC Mill
  3: ['temperature_celsius', 'current_amperes', 'vibration_level', 'rpm', 'air_pressure_bar'], // Air Compressor
};

const THRESHOLDS = {
  '3D Printer': {
    temperature_celsius: { warning: 60, critical: 70, min: 20 },
    current_amperes: { warning: 10, critical: 15, min: 0 },
  },
  'CNC Mill': {
    temperature_celsius: { warning: 65, critical: 75, min: 20 },
    current_amperes: { warning: 20, critical: 30, min: 0 },
    vibration_level: { warning: 6, critical: 10, min: 0 },
    rpm: { warning: 4000, critical: 5000, min: 0 },
    air_pressure_bar: { warning: 7, critical: 8, min: 0 },
  },
  'Air Compressor': {
    temperature_celsius: { warning: 55, critical: 65, min: 20 },
    current_amperes: { warning: 25, critical: 35, min: 0 },
    vibration_level: { warning: 4, critical: 7, min: 0 },
    rpm: { warning: 2000, critical: 2500, min: 0 },
    air_pressure_bar: { warning: 6, critical: 7, min: 0 },
  },
};

// Email configuration
const transporter = nodemailer.createTransport({
  service: 'gmail', // Replace with your SMTP service
  auth: {
    user: 'ffmouleesh@gmail.com', // Replace with your email
    pass: 'jmgu kruf menp vgno', // Replace with your app-specific password or SMTP password
  },
});

const RECIPIENTS = [
  'kaviyarasup24@gmail.com',
  
];

const sendEmailNotification = async (machine, sensor, value, status, timestamp) => {
  try {
    const mailOptions = {
      from: 'your-email@gmail.com', // Sender email
      to: RECIPIENTS.join(', '), // Comma-separated list of recipients
      subject: `Machine Health Alert: ${machine} ${status}`,
      text: `
        Machine: ${machine}
        Sensor: ${sensor}
        Status: ${status}
        Value: ${value}
        Timestamp: ${new Date(timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
        Please take appropriate action.
      `,
      html: `
        <h2>Machine Health Alert</h2>
        <p><strong>Machine:</strong> ${machine}</p>
        <p><strong>Sensor:</strong> ${sensor}</p>
        <p><strong>Status:</strong> ${status}</p>
        <p><strong>Value:</strong> ${value}</p>
        <p><strong>Timestamp:</strong> ${new Date(timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
        <p>Please take appropriate action.</p>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log(`Email sent for ${machine} ${sensor}: ${status} at ${timestamp}`);
  } catch (error) {
    console.error('Error sending email notification:', {
      message: error.message,
      stack: error.stack,
      machine,
      sensor,
      status,
      timestamp,
    });
  }
};

const getStatus = (machine, sensor, value) => {
  if (!value && value !== 0) {
    console.warn(`Missing or invalid value for ${machine} ${sensor}: ${value}`);
    return 'Unknown';
  }
  const { warning, critical, min } = THRESHOLDS[machine]?.[sensor] || { warning: Infinity, critical: Infinity, min: -Infinity };
  if (value < min || isNaN(value)) {
    console.error(`Invalid value for ${machine} ${sensor}: ${value} (min: ${min})`);
    return 'Unknown';
  }
  if (value >= critical) return 'Critical';
  if (value >= warning) return 'Warning';
  return 'Healthy';
};

exports.classifyMachineHealth = async (req, res) => {
  try {
    const { hours = 1 } = req.query; // Default to 1 hour if not specified
    console.log(`Classifying health for records in the last ${hours} hours`);

    const [rows] = await pool.query(`
      SELECT sd.*, am.machine_name
      FROM sensor_data sd
      JOIN assets_master am ON sd.asset_id = am.id
      WHERE sd.timestamp >= DATE_SUB(NOW(), INTERVAL ? HOUR)
      ORDER BY sd.asset_id, sd.timestamp DESC
    `, [parseInt(hours)]);

    if (rows.length === 0) {
      console.warn('No sensor data found for any machine within the last', hours, 'hours');
      return res.json([]);
    }

    const classifiedData = [];
    for (const row of rows) {
      const machine = row.machine_name;
      const assetId = row.asset_id;
      const sensors = ATTRIBUTES[assetId] || [];
      const statuses = {};
      let overallStatus = 'Healthy';
      let criticalTriggered = false;
      let notificationSent = false;

      if (!sensors.length) {
        console.warn(`No sensors defined for asset_id ${assetId} (${machine})`);
        overallStatus = 'Unknown';
      }

      console.log(`Processing record id=${row.id}, timestamp=${row.timestamp}, current health_status=${row.health_status}`);
      sensors.forEach(sensor => {
        const value = row[sensor];
        const status = getStatus(machine, sensor, value);
        statuses[sensor] = status;
        console.log(`Sensor ${sensor} for ${machine} at ${row.timestamp}: value=${value}, status=${status}`);
        if (status === 'Critical' || status === 'Warning') {
          if (!notificationSent) {
            sendEmailNotification(machine, sensor, value, status, row.timestamp);
            notificationSent = true; // Prevent multiple emails for the same record
          }
          if (status === 'Critical') {
            criticalTriggered = true;
            console.log(`Alert: ${machine} ${sensor} is Critical (${value}) at ${row.timestamp}`);
            overallStatus = 'Critical';
          } else if (status === 'Warning' && overallStatus !== 'Critical') {
            overallStatus = 'Warning';
          }
        }
      });

      console.log(`Updating health_status for record id=${row.id} to ${overallStatus}`);
      const [updateResult] = await pool.query(
        `
        UPDATE sensor_data
        SET health_status = ?, last_updated = NOW()
        WHERE id = ?
      `,
        [overallStatus, row.id]
      );

      if (updateResult.affectedRows === 0) {
        console.error(`Failed to update health_status for record id=${row.id}: No rows affected`);
      } else {
        console.log(`Successfully updated health_status for record id=${row.id} to ${overallStatus}`);
      }

      classifiedData.push({
        machine_id: row.asset_id,
        machine_name: machine,
        timestamp: row.timestamp,
        health_status: overallStatus,
        last_updated: new Date().toISOString(),
        statuses,
        data: {
          ...sensors.reduce((acc, sensor) => ({ ...acc, [sensor]: row[sensor] }), {}),
          health_status: overallStatus,
          last_updated: new Date().toISOString(),
        },
      });
    }

    res.json(classifiedData);
  } catch (error) {
    console.error('Error classifying machine health:', {
      message: error.message,
      stack: error.stack,
    });
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};

exports.getHealthHistory = async (req, res) => {
  try {
    const { machine, hours } = req.query;
    if (!machine || !hours) {
      return res.status(400).json({ error: 'Machine name and hours are required' });
    }

    const [rows] = await pool.query(
      `
      SELECT sd.timestamp, sd.health_status
      FROM sensor_data sd
      JOIN assets_master am ON sd.asset_id = am.id
      WHERE am.machine_name = ?
      AND sd.timestamp >= DATE_SUB(NOW(), INTERVAL ? HOUR)
      ORDER BY sd.timestamp DESC
    `,
      [machine, parseInt(hours)]
    );

    res.json(rows);
  } catch (error) {
    console.error('Error fetching health history:', error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};

exports.getLastTwoRecords = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT sd.*, am.machine_name
      FROM (
        SELECT *,
               ROW_NUMBER() OVER (PARTITION BY asset_id ORDER BY timestamp DESC) as rn
        FROM sensor_data
      ) sd
      JOIN assets_master am ON sd.asset_id = am.id
      WHERE sd.rn <= 2
      ORDER BY sd.asset_id, sd.timestamp DESC
    `);

    res.json(rows);
  } catch (error) {
    console.error('Error fetching last two records:', error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};