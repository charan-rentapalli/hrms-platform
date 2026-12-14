from sqlalchemy import Column, Integer, String, Date, ForeignKey
from app.database import Base


class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="employee")


class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(String(20), unique=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=True)

    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)

    email = Column(String(150), unique=True, nullable=False)
    phone = Column(String(20))

    date_of_birth = Column(Date)
    gender = Column(String(20))

    department_id = Column(Integer, ForeignKey("departments.id"))
    designation = Column(String(100))

    joining_date = Column(Date)
    employment_type = Column(String(30))
    status = Column(String(30), default="Active")
