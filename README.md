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

5. Seed product and category images:

   ```bash
   python manage.py seed_product_images
   ```

   Populates product images from `server/media/seed-products/` (local files) or falls back to URLs in `seed_data/product_images.json`.

   To seed both products and categories:

   ```bash
   python manage.py seed_product_images --categories
   ```

   To use the pre-recorded URL mapping directly (no local files needed):

   ```bash
   python manage.py seed_product_images --from-json --categories
   ```

   If you have Cloudinary credentials configured in `.env`, upload the images to Cloudinary instead:

   ```bash
   python manage.py seed_product_images --upload --categories
   ```

   This uploads all images with stable public IDs and saves the Cloudinary URLs to `seed_data/` for everyone else to use.

6. Start the Django development server:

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
```

## Admin Panel Setup

The admin panel uses Google OAuth authentication with environment-based authorization.

### Quick Setup

1. **Set Admin Email**: Add this to `server/.env`:
   ```env
   ADMIN_EMAIL=your-admin@gmail.com
   ```

2. **Restart Server**: Restart Django server to load the new configuration

3. **Login**: Visit `http://localhost:5173/admin/login` and sign in with your Google account

For detailed instructions, see [ADMIN_SETUP.md](ADMIN_SETUP.md)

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

# Admin Configuration
ADMIN_EMAIL=your-admin@gmail.com

# Email Configuration (optional, for welcome emails)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=your-email@gmail.com
EMAIL_HOST_PASSWORD=your-gmail-app-password
DEFAULT_FROM_EMAIL=your-email@gmail.com
```

## License

MIT License - feel free to use this project for learning and development.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.
