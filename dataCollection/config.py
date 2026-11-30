# /dataCollection/config.py

MACHINES_CONFIG = [
    {
        "SL.NO": "1222358",
        "IP": "192.168.1.5",
        "PORT": 8082,
        "paths": ["current", "sample", "assets", "probe"],
        "onlinePath": ["current"],
    },
    {
        "SL.NO": "MACHINE_02",
        "IP": "192.168.1.6",
        "PORT": 8082,
        "paths": ["current", "sample", "assets", "probe"],
        "onlinePath": ["current"],
    },
]

ONLINE_XML_DIR = "Online"
ONLINE_JSON_DIR = "OnlineJson"
HISTORY_DIR = "RecordHistory"

POLL_INTERVAL_SECONDS = 20
REQUEST_TIMEOUT_SECONDS = 5



#   **********************************************************************************************************************

# Logging Configuration 

# Only RecordHistory Path The current Path is stored in the History Table. The other paths are stored in the File System.

DB_HISTORY = 'CUMI_Machine_History'
TABLE_PREFIX = 'S1N'   #S1N[TAG_NO]  in the MACHINE Master

# Logging Configuration
SERVER_NAME = r"EDS\SQLEXPRESS02"

# Machine Master
DB_NAME = "CUMI_MACHINE_MASTER"
MACHINE_MASTER = "MachineMaster"


HISTORY_DIR = "RecordHistory"
ARCHIVE_DIR = "Archive"
LOG_POLL_INTERVAL_SECONDS = 10


# ALARM Configuration
CUMI_ALARM_DB = 'CUMI_ALARM_HISTORY'

ALARM_TABLE_PREFIX = 'S1N'   #S1N[TAG_NO]  in the MACHINE Master