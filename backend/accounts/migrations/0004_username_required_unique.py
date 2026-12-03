from django.db import migrations, models
from django.db.models.functions import Lower


class Migration(migrations.Migration):
    dependencies = [("accounts", "0003_user_profile_fields")]

    operations = [
        migrations.AlterField("user", "username", models.CharField(max_length=30)),
        migrations.AddConstraint(
            "user", models.UniqueConstraint(Lower("username"), name="users_username_ci_unique")
        ),
    ]
