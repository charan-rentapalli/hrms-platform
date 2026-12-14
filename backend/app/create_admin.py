
from app.database import SessionLocal
from app.models import User

def create_admin():
    email = input("Enter the registered HR Admin email: ").strip().lower()

    db = SessionLocal()

    try:
        user = db.query(User).filter(
            User.email.ilike(email)
        ).first()

        if not user:
            print("Account not found. Ask the recipient to register first.")
            return

        if user.role.lower() == "admin":
            print("This account is already an HR Admin.")
            return

        confirm = input(
            f"Promote {user.email} to HR Admin? (yes/no): "
        ).strip().lower()

        if confirm != "yes":
            print("Cancelled.")
            return

        user.role = "admin"
        db.commit()

        print("HR Admin access granted successfully.")

    except Exception as e:
        db.rollback()
        print("Error:", e)

    finally:
        db.close()


if __name__ == "__main__":
    create_admin()
