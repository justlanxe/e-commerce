# Quick Start Guide

## Prerequisites

- Node.js v18+
- Python 3.9+
- pip

## Setup Instructions

### 1. Backend Setup (Terminal 1)

```bash
# Navigate to server directory
cd server

# Create virtual environment (optional but recommended)
python -m venv venv
venv\Scripts\activate  # On Windows
# source venv/bin/activate  # On Mac/Linux

# Install dependencies
pip install -r requirements.txt

# Run migrations
python manage.py migrate

# Start Django server
python manage.py runserver
```

Server runs at: http://localhost:8000

### 2. Frontend Setup (Terminal 2)

```bash
# Navigate to client directory
cd client

# Install dependencies (if not already done)
npm install

# Start development server
npm run dev
```

Client runs at: http://localhost:5173

## Quick Commands

### Backend

```bash
cd server
python manage.py runserver              # Start server
python manage.py makemigrations        # Create migrations
python manage.py migrate               # Apply migrations
python manage.py createsuperuser       # Create admin user
```

### Frontend

```bash
cd client
npm run dev                            # Start dev server
npm run build                          # Build for production
npm run preview                        # Preview production build
```

## API Endpoints

- Health: http://localhost:8000/api/health/
- Products: http://localhost:8000/api/products/
- Categories: http://localhost:8000/api/categories/
- Admin: http://localhost:8000/admin/

## Frontend Routes

- Home: http://localhost:5173/
- Category: http://localhost:5173/category/tote-bags
- Product: http://localhost:5173/product/1
- Login: http://localhost:5173/login

## Troubleshooting

### Port Already in Use

```bash
# Backend (Windows)
netstat -ano | findstr :8000
taskkill /PID <PID> /F

# Frontend (Windows)
netstat -ano | findstr :5173
taskkill /PID <PID> /F
```

### CORS Issues

Make sure the Django server is running and CORS settings in `server/ecommerce/settings.py` include `http://localhost:5173`

### Module Not Found

```bash
# Backend
pip install -r requirements.txt

# Frontend
npm install
```
