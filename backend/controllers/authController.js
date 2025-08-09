const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

// Database connection configuration
const dbConfig = {
  host: 'localhost',
  port:'3306',
  user: 'root',
  password: '', // Replace with your MySQL password
  database: 'abb',
  waitForConnections: true,
};

// Login user
exports.loginUser = async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    // Create database connection
    const connection = await mysql.createConnection(dbConfig);

    // Query to find user by username
    const [rows] = await connection.execute(
      'SELECT * FROM users WHERE username = ?',
      [username]
    );

    if (rows.length === 0) {
      await connection.end();
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const user = rows[0];

    // Compare provided password with stored password
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      await connection.end();
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // Successful login
    await connection.end();
    res.status(200).json({
      message: 'Login successful',
      user: {
        id: user.id,
        username: user.username,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error during login' });
  }
};