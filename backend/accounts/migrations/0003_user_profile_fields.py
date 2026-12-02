import re

from django.db import migrations, models

import accounts.models


def backfill_username(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    taken = set()
    for u in User.objects.order_by("created_at"):
        base = re.sub(r"[^a-z0-9_]", "", u.email.split("@")[0].lower())[:24] or "user"
        base = base.ljust(3, "0")
        name, n = base, 1
        while name in taken:
            n += 1
            name = f"{base}{n}"
        taken.add(name)
        u.username = name
        u.save(update_fields=["username"])


class Migration(migrations.Migration):
    dependencies = [("accounts", "0002_email_ci_unique")]

    operations = [
        migrations.AddField("user", "username", models.CharField(max_length=30, null=True)),
        migrations.AddField("user", "address", models.TextField(blank=True, default=""), preserve_default=False),
        migrations.AddField("user", "bio", models.TextField(blank=True, default=""), preserve_default=False),
        migrations.AddField(
            "user", "avatar", models.ImageField(blank=True, upload_to=accounts.models.avatar_path)
        ),
        migrations.AddField("user", "is_active", models.BooleanField(default=True)),
        migrations.RunPython(backfill_username, migrations.RunPython.noop),
    ]
