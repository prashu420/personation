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

-- Create the presentations table with source and delivered file fields, end_client, and timezone
CREATE TABLE presentations (
    presentation_id SERIAL PRIMARY KEY,
    salesperson_id INT NOT NULL REFERENCES users(user_id), -- Links to the salesperson who owns it
    
    -- Source file fields
    source_file_name VARCHAR(255) NOT NULL,
    source_file_path VARCHAR(255) NOT NULL, -- Stores S3 URL for PPT/PDF
    source_upload_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    source_uploaded_by INT NOT NULL REFERENCES users(user_id), -- Who uploaded the source file
    
    -- Delivered file fields (nullable as they're added later in workflow)
    delivered_file_name VARCHAR(255),
    delivered_file_path VARCHAR(255),
    delivered_upload_date TIMESTAMP,
    delivered_by INT REFERENCES users(user_id), -- Who uploaded the delivered file
    
    expected_delivery_date TIMESTAMP NOT NULL, -- Reverted to TIMESTAMP (without timezone)
    timezone VARCHAR(50), -- Added to store the selected timezone (e.g., 'Asia/Kolkata')
    voice_note_path VARCHAR(255) DEFAULT NULL, -- Stores S3 URL for voice note (optional)
    
    status VARCHAR(50) CHECK (status IN (
        'pending', -- Initial state when uploaded
        'pending_admin_approval', -- Waiting for Sub-Admin/Admin approval
        'admin_approved', -- Approved by Sub-Admin/Admin, ready for Super Admin
        'work_in_progress',
        'completed',
        'delivered', -- Replaced 'revised' with 'delivered'
        'delivered_via_email', -- When super admin delivers manually via email
        'changes_requested', -- Changes requested by User/Sub-Admin/Admin
        'approved' -- Final approval by User/Sub-Admin/Admin
    )) NOT NULL DEFAULT 'pending',
    notes TEXT, -- For additional notes
    end_client VARCHAR(100) -- For end client name
);

-- Create indexes for performance on presentations table
CREATE INDEX idx_presentations_status ON presentations(status);
CREATE INDEX idx_presentations_salesperson_id ON presentations(salesperson_id);
CREATE INDEX idx_presentations_source_uploaded_by ON presentations(source_uploaded_by);
CREATE INDEX idx_presentations_delivered_by ON presentations(delivered_by);

-- Create the audit_log table for tracking user actions
CREATE TABLE audit_log (
    log_id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id),
    action VARCHAR(50) NOT NULL, -- e.g., 'uploaded', 'downloaded', 'revised', 'approved'
    presentation_id INT REFERENCES presentations(presentation_id) DEFAULT NULL,
    file_type VARCHAR(10) CHECK (file_type IN ('source', 'delivered')) NOT NULL, -- Which file the action refers to
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create the presentation_comments table for tracking feedback
CREATE TABLE presentation_comments (
    comment_id SERIAL PRIMARY KEY,
    presentation_id INT NOT NULL REFERENCES presentations(presentation_id),
    user_id INT NOT NULL REFERENCES users(user_id),
    comment_text TEXT NOT NULL,
    file_type VARCHAR(10) CHECK (file_type IN ('source', 'delivered')) NOT NULL, -- Which file the comment refers to
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create index for performance on presentation_comments
CREATE INDEX idx_presentation_comments_presentation_id ON presentation_comments(presentation_id);

-- Create the approval_history table to track the approval workflow
CREATE TABLE approval_history (
    history_id SERIAL PRIMARY KEY,
    presentation_id INT NOT NULL REFERENCES presentations(presentation_id),
    approved_by INT NOT NULL REFERENCES users(user_id),
    approval_status VARCHAR(50) CHECK (approval_status IN (
        'pending', 'pending_admin_approval', 'admin_approved', 'delivered', 'delivered_via_email', 'changes_requested', 'approved'
    )) NOT NULL, -- Same values as presentations.status, with 'revised' replaced by 'delivered'
    file_type VARCHAR(10) CHECK (file_type IN ('source', 'delivered')) NOT NULL, -- Which file the approval refers to
    approval_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notes TEXT -- Optional notes for the approval/rejection
);

-- Create index for performance on approval_history
CREATE INDEX idx_approval_history_presentation_id ON approval_history(presentation_id);

-- Create the notifications table
CREATE TABLE notifications (
    notification_id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id),
    presentation_id INT REFERENCES presentations(presentation_id),
    message TEXT NOT NULL,
    notification_type VARCHAR(50) NOT NULL, -- e.g., 'file_upload', 'comment_added', 'status_change'
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better performance when querying notifications
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_presentation_id ON notifications(presentation_id);
CREATE INDEX idx_notifications_is_read ON notifications(is_read);
CREATE INDEX idx_notifications_created_at ON notifications(created_at);

-- Create the presentation_workflow_view with both source and delivered file info, including timezone
CREATE VIEW presentation_workflow_view AS
SELECT 
    p.presentation_id,
    p.source_file_name,
    p.source_file_path,
    p.source_upload_date,
    p.delivered_file_name,
    p.delivered_file_path, 
    p.delivered_upload_date,
    p.expected_delivery_date,
    p.timezone, -- Added timezone to the view
    p.voice_note_path,
    p.status,
    p.notes AS presentation_notes,
    p.end_client,
    u_salesperson.username AS salesperson_name,
    u_source.username AS source_uploaded_by_name,
    u_delivered.username AS delivered_by_name,
    d.department_name,
    r.region_name,
    (SELECT COUNT(*) FROM presentation_comments pc WHERE pc.presentation_id = p.presentation_id) AS comment_count,
    (SELECT MAX(created_at) FROM presentation_comments pc WHERE pc.presentation_id = p.presentation_id) AS last_comment_date,
    (SELECT approval_date FROM approval_history ah WHERE ah.presentation_id = p.presentation_id ORDER BY approval_date DESC LIMIT 1) AS last_approval_date
FROM 
    presentations p
JOIN 
    users u_salesperson ON p.salesperson_id = u_salesperson.user_id
JOIN 
    users u_source ON p.source_uploaded_by = u_source.user_id
LEFT JOIN
    users u_delivered ON p.delivered_by = u_delivered.user_id
LEFT JOIN 
    departments d ON u_salesperson.department_id = d.department_id
LEFT JOIN 
    regions r ON u_salesperson.region_id = r.region_id;

-- Create a view to get user notifications with related information
CREATE VIEW user_notifications_view AS
SELECT 
    n.notification_id,
    n.user_id,
    n.presentation_id,
    n.message,
    n.notification_type,
    n.is_read,
    n.created_at,
    p.source_file_name,
    p.delivered_file_name,
    p.status AS presentation_status,
    u.username AS recipient_username,
    u.role AS recipient_role,
    u_salesperson.username AS presentation_owner
FROM 
    notifications n
LEFT JOIN
    presentations p ON n.presentation_id = p.presentation_id
JOIN
    users u ON n.user_id = u.user_id
LEFT JOIN
    users u_salesperson ON p.salesperson_id = u_salesperson.user_id;