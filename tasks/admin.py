from django.contrib import admin
from .models import Workspace, Membership, Project, Task

# Register your models here.

admin.site.register(Workspace)
admin.site.register(Membership)
admin.site.register(Project)
admin.site.register(Task)