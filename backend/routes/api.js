const express = require('express');
const multer = require('multer');
const router = express.Router();
const machineController = require('../controllers/machineController.js');
const dataController = require('../controllers/dataController.js');
const { loginUser } = require('../controllers/authController.js');
// Configure multer to store files in memory
const upload = multer({ storage: multer.memoryStorage() });

router.get('/data', machineController.classifyMachineHealth);
router.get('/last-two', machineController.getLastTwoRecords);
router.get('/historical', dataController.getHistoricalData);
router.post('/upload', upload.single('file'), dataController.uploadData);
router.get('/health-history', machineController.getHealthHistory);
router.post('/login', loginUser);

module.exports = router;