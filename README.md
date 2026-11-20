# PFE Management Platform

Web platform for managing end-of-studies projects (PFE):
subjects, applications, assignments, documents, defenses.

## Stack
- Backend: Node.js + Express
- Database: MongoDB
- Frontend: React + Vite

## Run the backend (development)
1. Install Node.js (LTS), Git and MongoDB Community Server.
2. In `backend/`, copy `.env.example` to `.env` and set SESSION_SECRET
   to a long random text:
   node -p "require('crypto').randomBytes(48).toString('hex')"
3. `npm install`
4. `npm run seed`   (test data, development only)
5. `npm run dev`
6. `npm test`       (automated tests, separate test database)

## Security
Security requirements are implemented feature by feature, with automated
tests. Never commit `.env` or any secret.