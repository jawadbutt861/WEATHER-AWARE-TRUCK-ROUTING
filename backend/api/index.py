import os
from config.wsgi import application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
