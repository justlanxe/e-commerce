# E-Commerce Platform

A full-stack e-commerce platform with Django REST API backend and React + TypeScript frontend.

## Project Structure

```
e-commerce/
├── client/          # React + TypeScript frontend
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── lib/
│   └── package.json
│
└── server/          # Django REST API backend
    ├── ecommerce/
    ├── templates/
    ├── manage.py
    └── requirements.txt
```

## Tech Stack

### Frontend (Client)

- **React 18** with **TypeScript**
- **Vite** - Fast build tool
- **Tailwind CSS** - Utility-first CSS framework
- **ShadCN UI** - Reusable component library
- **React Router** - Client-side routing
- **Axios** - HTTP client for API calls
- **Lucide React** - Icon library

### Backend (Server)

- **Django 4.2+** - Python web framework
- **Django REST Framework** - RESTful API toolkit
- **django-cors-headers** - CORS middleware
- **SQLite** - Database (development)

## Getting Started

### Prerequisites

- **Node.js** (v18 or higher)
- **Python** (v3.9 or higher)
- **pip** (Python package manager)

### Backend Setup

1. Navigate to the server directory:

   ```bash
   cd server
   ```

2. Create a virtual environment (recommended):

   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. Install dependencies:

   ```bash
   pip install -r requirements.txt
   ```

4. Run migrations:

   ```bash
   python manage.py migrate
   ```

5. Start the Django development server:

   ```bash
   python manage.py runserver
   ```

   The API will be available at `http://localhost:8000`

### Frontend Setup

1. Navigate to the client directory:

   ```bash
   cd client
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

   The app will be available at `http://localhost:5173`

## API Endpoints

### Products

- `GET /api/products/` - Get all products
- `GET /api/products/:id/` - Get product by ID

### Categories

- `GET /api/categories/` - Get all categories
- `GET /api/categories/:slug/products/` - Get products by category

### Health

- `GET /api/health/` - Health check endpoint

## Features

- ✅ Product browsing and filtering
- ✅ Category-based navigation
- ✅ Product detail pages
- ✅ Responsive design
- ✅ Dark mode support
- ✅ RESTful API
- ✅ CORS enabled
- ✅ TypeScript type safety

## Development

### Frontend Development

```bash
cd client
npm run dev        # Start dev server
npm run build      # Build for production
npm run preview    # Preview production build
```

### Backend Development

```bash
cd server
python manage.py runserver      # Start Django server
python manage.py makemigrations # Create migrations
python manage.py migrate        # Apply migrations
python manage.py createsuperuser # Create admin user
```

## Environment Variables

### Client (.env)

```env
VITE_API_URL=http://localhost:8000
```

### Server (.env)

```env
DEBUG=True
SECRET_KEY=your-secret-key
DATABASE_URL=sqlite:///db.sqlite3
```

## License

MIT License - feel free to use this project for learning and development.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.
