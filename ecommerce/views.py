from django.shortcuts import render
from datetime import datetime


def home(request):
    """
    View function for the home page
    """
    context = {
        'current_time': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    }
    return render(request, 'home.html', context)

def login(request):
    """
    View function for the login page
    """
    context = {
        'current_time': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    }
    return render(request, 'login.html', context)

def category(request):
    """
    View function for the category page
    """
    context = {
        'current_time': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    }
    return render(request, 'category.html', context)

def product(request):
    """
    View function for the product page
    """
    context = {
        'current_time': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    }
    return render(request, 'product.html', context)
