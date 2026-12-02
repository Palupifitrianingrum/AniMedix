from django.core.validators import MinValueValidator
from django.db import migrations, models

import accounts.models


def keep_decided_visible(apps, schema_editor):
    # profil yang sudah diputuskan admin tetap tampil di daftar; yang masih pending wajib kirim berkas
    VetProfile = apps.get_model("accounts", "VetProfile")
    for v in VetProfile.objects.exclude(verification_status="pending"):
        v.submitted_at = v.created_at
        v.save(update_fields=["submitted_at"])


def doc():
    return models.FileField(upload_to=accounts.models.vet_doc_path, storage=accounts.models.PrivateStorage(), blank=True)


class Migration(migrations.Migration):
    dependencies = [("accounts", "0004_username_required_unique")]

    operations = [
        migrations.RenameField("vetprofile", "license_number", "str_number"),
        migrations.AlterField("vetprofile", "str_number", models.CharField(max_length=100, blank=True)),
        migrations.AddField("vetprofile", "sip_number", models.CharField(max_length=100, blank=True, default=""), preserve_default=False),
        migrations.AddField("vetprofile", "city", models.CharField(max_length=100, blank=True, default=""), preserve_default=False),
        migrations.AddField("vetprofile", "experience_years", models.PositiveSmallIntegerField(null=True, blank=True)),
        migrations.AddField(
            "vetprofile", "fee",
            models.DecimalField(max_digits=10, decimal_places=0, null=True, blank=True, validators=[MinValueValidator(0)]),
        ),
        migrations.AddField("vetprofile", "str_file", doc()),
        migrations.AddField("vetprofile", "sip_file", doc()),
        migrations.AddField("vetprofile", "diploma_file", doc()),
        migrations.AddField("vetprofile", "rejection_reason", models.TextField(blank=True, default=""), preserve_default=False),
        migrations.AddField("vetprofile", "revision_note", models.TextField(blank=True, default=""), preserve_default=False),
        migrations.AddField("vetprofile", "submitted_at", models.DateTimeField(null=True, blank=True)),
        migrations.RemoveField("vetprofile", "verification_document_url"),
        migrations.AlterField(
            "vetprofile", "verification_status",
            models.CharField(
                max_length=20, default="pending",
                choices=[("pending", "Pending"), ("revision", "Revision"), ("verified", "Verified"), ("rejected", "Rejected")],
            ),
        ),
        migrations.RunPython(keep_decided_visible, migrations.RunPython.noop),
    ]
