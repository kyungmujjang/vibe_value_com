"""테스트는 이 컴퓨터 안 시험 서버(127.0.0.1)를 쓰므로 내부망 막기를 끈다. 막기 자체는 test_netguard.py가 켜서 시험한다."""
from scanner import netguard

netguard.ALLOW_PRIVATE = True
