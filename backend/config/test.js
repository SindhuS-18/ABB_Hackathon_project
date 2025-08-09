
const mysql = require('mysql2/promise');
const bcrypt =require( 'bcryptjs');

// Database connection configuration
const dbConfig = {
  host: 'localhost',
  port:"3306",
  user: 'root', // Replace with your MySQL username
  password: '', // Replace with your MySQL password
  database: 'abb'
};

async function hashAndInsertUsers() {
  try {
    // Create database connection
    const connection = await mysql.createConnection(dbConfig);
    console.log('Connected to MySQL database');

    // Hash passwords
    const salt = await bcrypt.genSalt(10);
    const adminPassword = await bcrypt.hash('admin123', salt);
    const staffPassword = await bcrypt.hash('staff123', salt);
    console.log('Hashed passwords:');
    console.log('admin123:', adminPassword);
    console.log('staff123:', staffPassword);

    // Drop existing users table if it exists
    await connection.execute('DROP TABLE IF EXISTS users');
    console.log('Dropped existing users table');

    // Create users table
    await connection.execute(`
      CREATE TABLE users (
        id INT PRIMARY KEY AUTO_INCREMENT,
        username VARCHAR(50) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        role ENUM('admin', 'staff') NOT NULL
      )
    `);
    console.log('Created users table');

    // Insert users with hashed passwords
    await connection.execute(
      'INSERT INTO users (username, password, role) VALUES (?, ?, ?), (?, ?, ?)',
      ['admin', adminPassword, 'admin', 'staff', staffPassword, 'staff']
    );
    console.log('Inserted users with hashed passwords');

    // Verify inserted data
    const [rows] = await connection.execute('SELECT * FROM users');
    console.log('Users in database:', rows);

    // Close connection
    await connection.end();
    console.log('Database connection closed');
  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Run the function
hashAndInsertUsers();
