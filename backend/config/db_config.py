# backend/config/db_config.py

import pyodbc

from config.settings import SERVER_NAME

def get_connection(database):
    conn = None
    try:
        conn = pyodbc.connect(
            f"""
            DRIVER={{ODBC Driver 17 for SQL Server}};
            SERVER={SERVER_NAME};
            DATABASE={database};
            Trusted_Connection=yes;
            """
        )
        return conn
    except Exception as e:
        print(f"Error connecting to database: {e}")
        return None


# def get_connection(database_name):
#     try:
#         conn = pyodbc.connect(
#             f"""
#             DRIVER={{ODBC Driver 17 for SQL Server}};
#             SERVER={SERVER_NAME};
#             DATABASE={database_name};
#             UID={{edsadmin}};
#             PWD={{Welcome@2026}};
#             """
#         )
#         return conn
#     except Exception as e:
#         print(e)
#         return None