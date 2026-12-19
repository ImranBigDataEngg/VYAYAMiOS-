@echo off
setlocal
rem Creates a private Play upload key (upload.jks) and prints the GitHub secrets to add.
rem Needs keytool, which ships with Android Studio (jbr\bin) or any JDK.
rem Keep upload.jks and its password safe: losing them blocks future Play updates.
cd /d "%~dp0\.."
if exist upload.jks (echo upload.jks already exists; refusing to overwrite. & pause & exit /b 1)
where keytool >nul 2>nul || (echo keytool not found. Add "C:\Program Files\Android\Android Studio\jbr\bin" to PATH or install a JDK. & pause & exit /b 1)
set /p PW=Choose a keystore password (6+ chars): 
keytool -genkeypair -v -keystore upload.jks -alias vyayam-upload -keyalg RSA -keysize 4096 -validity 10000 -storepass "%PW%" -keypass "%PW%" -dname "CN=VYAYAM upload, O=ImranI" || (pause & exit /b 1)
certutil -f -encode upload.jks upload.b64.txt >nul
powershell -NoProfile -Command "(Get-Content upload.b64.txt | Where-Object {$_ -notmatch '-----'}) -join '' | Set-Content -NoNewline upload.b64.txt"
echo.
echo Done. Add these at GitHub ^> VYAYAMCLAUDE ^> Settings ^> Secrets and variables ^> Actions:
echo   VYAYAM_UPLOAD_KEYSTORE_B64   = contents of upload.b64.txt
echo   VYAYAM_UPLOAD_STORE_PASSWORD = the password you chose
echo   VYAYAM_UPLOAD_KEY_PASSWORD   = the same password
echo   VYAYAM_UPLOAD_ALIAS          = vyayam-upload
echo Then delete upload.b64.txt and store upload.jks outside the repo (it is git-ignored).
pause
