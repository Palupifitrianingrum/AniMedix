from django.test import SimpleTestCase
from drf_spectacular.generators import SchemaGenerator


class SchemaTests(SimpleTestCase):
    def test_schema_generates_with_key_endpoints(self):
        schema = SchemaGenerator().get_schema(request=None, public=True)
        paths = schema["paths"]
        for p in ("/api/auth/login/", "/api/users/me/", "/api/vets/me/verification/",
                  "/api/admin/vets/{id}/verify/", "/api/admin/settings/", "/api/settings/"):
            self.assertIn(p, paths)
        self.assertIn("jwtAuth", schema["components"]["securitySchemes"])
