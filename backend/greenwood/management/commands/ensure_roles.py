"""Create the Principal and Clerk Django Auth groups and default accounts.

Runs on server start so a fresh database is immediately usable with scoped
authority roles matching the business roles in the model. When
DJANGO_SUPERUSER_USERNAME / DJANGO_SUPERUSER_PASSWORD (or
DJANGO_SUPERUSER_EMAIL) are provided, a superuser with Principal authority
is ensured as well.
"""
import os

from django.contrib.auth.models import Group, User
from django.core.management.base import BaseCommand

from greenwood import authentication


class Command(BaseCommand):
    help = "Ensure Authentication role groups (Principal, Clerk) and default accounts exist."

    def handle(self, *args, **options):
        groups = authentication.ensure_role_groups()

        if not User.objects.filter(username=authentication.default_principal_username()).exists():
            user = User.objects.create_user(
                username=authentication.default_principal_username(),
                password=authentication.default_principal_password(),
            )
            user.is_staff = True
            user.save(update_fields=["is_staff"])
            user.groups.add(groups[authentication.ROLE_PRINCIPAL])
            self.stdout.write(f"Created Principal account '{user.username}'.")

        if not User.objects.filter(username=authentication.default_clerk_username()).exists():
            user = User.objects.create_user(
                username=authentication.default_clerk_username(),
                password=authentication.default_clerk_password(),
            )
            user.groups.add(groups[authentication.ROLE_CLERK])
            self.stdout.write(f"Created Clerk account '{user.username}'.")

        superuser_name = os.environ.get("DJANGO_SUPERUSER_USERNAME")
        superuser_password = os.environ.get("DJANGO_SUPERUSER_PASSWORD")
        if superuser_name and superuser_password:
            existing = User.objects.filter(username=superuser_name).first()
            if existing is None:
                User.objects.create_superuser(
                    username=superuser_name,
                    email=os.environ.get("DJANGO_SUPERUSER_EMAIL", ""),
                    password=superuser_password,
                )
            else:
                existing.set_password(superuser_password)
                existing.is_superuser = True
                existing.is_staff = True
                existing.save()
            target = User.objects.get(username=superuser_name)
            target.groups.add(groups[authentication.ROLE_PRINCIPAL])
            self.stdout.write(f"Ensured superuser '{superuser_name}'.")
