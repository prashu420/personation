# Presentation System

A Next.js application for managing sales presentations with role-based access control.

## Features

- Role-based access control (Salesperson, Sub-Admin, Admin, Super Admin)
- File upload for presentations and voice notes
- Local file storage
- PostgreSQL database integration
- Secure authentication with NextAuth.js

## Prerequisites

- Node.js 18.x or later
- PostgreSQL 12.x or later
- npm or yarn

## Setup

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd presentation-system
   ```

2. Install dependencies:
   ```bash
   npm install
   # or
   yarn install
   ```

3. Set up the database:
   - Create a PostgreSQL database named `presentation_system`
   - Run the schema SQL provided in the requirements document

4. Configure environment variables:
   - Copy `.env.example` to `.env`
   - Update the PostgreSQL credentials and NextAuth secret

5. Create required directories:
   ```bash
   mkdir -p public/uploads/original
   mkdir -p public/uploads/revised
   mkdir -p public/voice_notes
   ```

6. Start the development server:
   ```bash
   npm run dev
   # or
   yarn dev
   ```

## Project Structure

```
presentation-system/
├── app/
│   ├── api/
│   │   ├── auth/
│   │   ├── upload/
│   │   └── presentations/
│   ├── auth/
│   ├── salesperson/
│   └── globals.css
├── lib/
│   ├── db.ts
│   └── auth.ts
├── public/
│   ├── uploads/
│   └── voice_notes/
└── package.json
```

## API Endpoints

- `POST /api/auth/[...nextauth]` - Authentication
- `POST /api/upload` - File upload
- `GET /api/presentations` - Get presentations

## User Roles

1. **Salesperson**
   - Upload presentations
   - View own presentations
   - Add voice notes

2. **Sub-Admin**
   - View presentations in their department and region

3. **Admin**
   - View all presentations in their department

4. **Super Admin**
   - Full access to all features
   - User management
   - Department and region management

## Security

- Password hashing with bcrypt
- JWT-based authentication
- Role-based access control
- Secure file upload validation

## Contributing

1. Fork the repository
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## License

This project is licensed under the MIT License. 