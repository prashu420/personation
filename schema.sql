-- Create the departments table
CREATE TABLE departments (
    department_id SERIAL PRIMARY KEY,
    department_name VARCHAR(100) UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create the regions table
CREATE TABLE regions (
    region_id SERIAL PRIMARY KEY,
    region_name VARCHAR(100) NOT NULL,
    department_id INT NOT NULL REFERENCES departments(department_id), -- Regions are department-specific
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_region_per_dept UNIQUE (region_name, department_id) -- Ensures unique region names within a department
);

-- Create the users table
CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL, -- Store hashed passwords
    role VARCHAR(20) CHECK (role IN ('salesperson', 'sub_admin', 'admin', 'super_admin')) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    department_id INT REFERENCES departments(department_id) DEFAULT NULL, -- NULL for Admins and Super Admins
    region_id INT REFERENCES regions(region_id) DEFAULT NULL, -- NULL for Admins and Super Admins
    is_active BOOLEAN DEFAULT TRUE, -- For deactivating users
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create the presentations table with expected_delivery_date as TIMESTAMP
CREATE TABLE presentations (
    presentation_id SERIAL PRIMARY KEY,
    salesperson_id INT NOT NULL REFERENCES users(user_id), -- Links to the salesperson who owns it
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(255) NOT NULL, -- Stores S3 URL for PPT/PDF
    expected_delivery_date TIMESTAMP NOT NULL, -- Changed from DATE to TIMESTAMP
    voice_note_path VARCHAR(255) DEFAULT NULL, -- Stores S3 URL for voice note (optional)
    upload_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    uploaded_by INT NOT NULL REFERENCES users(user_id), -- Who uploaded it (Salesperson or Super Admin)
    type VARCHAR(10) CHECK (type IN ('original', 'revised')) NOT NULL,
    original_presentation_id INT REFERENCES presentations(presentation_id) DEFAULT NULL -- Links revised to original
);

-- Create the audit_log table (optional, for tracking user actions)
CREATE TABLE audit_log (
    log_id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id),
    action VARCHAR(50) NOT NULL, -- e.g., 'uploaded', 'downloaded', 'revised'
    presentation_id INT REFERENCES presentations(presentation_id) DEFAULT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);