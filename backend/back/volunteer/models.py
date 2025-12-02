from django.db import models



class Student(models.Model):
    student_id = models.AutoField(primary_key=True)
    first_name = models.CharField(max_length=50)
    last_name  = models.CharField(max_length=50)
    email      = models.CharField(max_length=100, unique=True, null=True, blank=True)
    phone      = models.CharField(max_length=15, null=True, blank=True)
    grade_level = models.IntegerField(null=True, blank=True)
    created_at  = models.DateTimeField()

    class Meta:
        db_table = "students"
        managed = False
    
    def full_name(self):
        return f"{self.first_name} {self.last_name}"

class Supervisor(models.Model):
    supervisor_id = models.AutoField(primary_key=True)
    first_name = models.CharField(max_length=50)
    last_name = models.CharField(max_length=50)
    email = models.CharField(max_length=100, blank=True, null=True)
    phone = models.CharField(max_length=15, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'supervisors'
        managed = False

    def full_name(self):
        return f"{self.first_name} {self.last_name}"
    

class VolunteerHours(models.Model):
    log_id = models.AutoField(primary_key=True)
    student = models.ForeignKey(Student, on_delete=models.CASCADE, db_column="student_id")
    supervisor_id = models.IntegerField(null=True, blank=True)
    activity = models.CharField(max_length=100)
    organization = models.CharField(max_length=100, null=True, blank=True)
    hours = models.DecimalField(max_digits=5, decimal_places=2)
    date = models.DateField()
    notes = models.TextField(null=True, blank=True)
    verified = models.BooleanField(default=False)
    created_at = models.DateTimeField()

    class Meta:
        db_table = "volunteer_hours"
        managed = False

class UserAccount(models.Model):
    id = models.AutoField(primary_key=True)
    # relations are nullable; one of student or supervisor must be set (enforced at DB level)
    student = models.ForeignKey(Student, on_delete=models.CASCADE, blank=True, null=True)
    supervisor = models.ForeignKey(Supervisor, on_delete=models.CASCADE, blank=True, null=True)
    hashed_password = models.TextField()
    password_algo = models.CharField(max_length=32, default='bcrypt')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'user_accounts'
        managed = False