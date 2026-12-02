from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from accounts.models import User


class Command(BaseCommand):
    help = "Hapus akun yang belum verifikasi email melewati batas hari tertentu (default 7 hari)."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=7)

    def handle(self, *args, **options):
        cutoff = timezone.now() - timedelta(days=options["days"])
        deleted, _ = User.objects.filter(
            email_verified=False,
            is_superuser=False,
            created_at__lt=cutoff,
        ).delete()
        self.stdout.write(f"Dihapus {deleted} baris terkait akun belum terverifikasi.")
