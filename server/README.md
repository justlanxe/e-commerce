# E-Commerce Backend API

Django REST Framework backend for the e-commerce platform.

## Tech Stack

- Django 4.2+
- Django REST Framework
- django-cors-headers
- SQLite (development)
- Python 3.9+

## Getting Started

### Create Virtual Environment

```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

### Install Dependencies

```bash
pip install -r requirements.txt
```

### Run Migrations

```bash
python manage.py migrate
```

### Create Superuser (Optional)

```bash
python manage.py createsuperuser
```

### Start Development Server

```bash
python manage.py runserver
```

The API will run on `http://localhost:8000`

## API Endpoints

### Products

- `GET /api/products/` - List all products
- `GET /api/products/{id}/` - Get product details

### Categories

- `GET /api/categories/` - List all categories
- `GET /api/categories/{slug}/products/` - Get products by category

### Health Check

- `GET /api/health/` - API health status

### Admin

- `GET /admin/` - Django admin panel

## Project Structure

```
server/
├── ecommerce/
│   ├── __init__.py
│   ├── settings.py      # Django settings
│   ├── urls.py          # URL routing
│   ├── views.py         # API views
│   ├── serializers.py   # DRF serializers
│   ├── wsgi.py
│   └── asgi.py
├── templates/           # Django templates
├── manage.py
└── requirements.txt
```

## Configuration

### CORS Settings

CORS is configured to allow requests from the React frontend:

```python
CORS_ALLOWED_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
]
```

### REST Framework Settings

```python
REST_FRAMEWORK = {
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.AllowAny',
    ],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 12,
}
```

## Database

The project uses SQLite for development. The database file is `db.sqlite3`.

For production, configure PostgreSQL or MySQL in `settings.py`.

## Development

### Create New App

```bash
python manage.py startapp app_name
```

### Make Migrations

```bash
python manage.py makemigrations
python manage.py migrate
```

### Run Tests

```bash
python manage.py test
```

### Shell

```bash
python manage.py shell
```

## Deployment

1. Set `DEBUG = False` in settings.py
2. Configure `ALLOWED_HOSTS`
3. Use environment variables for sensitive data
4. Set up a production database
5. Configure static file serving
6. Use a production server (gunicorn, uwsgi)

## Security

- Change the `SECRET_KEY` in production
- Use environment variables for sensitive data
- Enable HTTPS in production
- Configure CSRF settings
- Set appropriate CORS origins

## Adding Models

1. Create models in `ecommerce/models.py` or in a new app
2. Create serializers in `ecommerce/serializers.py`
3. Create views in `ecommerce/views.py`
4. Add URL patterns in `ecommerce/urls.py`
5. Run migrations

## Environment Variables

Create a `.env` file (not tracked in git):

```env
DEBUG=True
SECRET_KEY=your-secret-key-here
DATABASE_URL=sqlite:///db.sqlite3
ALLOWED_HOSTS=localhost,127.0.0.1
```
