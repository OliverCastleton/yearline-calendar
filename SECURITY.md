# Security

Please report vulnerabilities privately: open the **Security** tab of this repository and choose **Report a vulnerability**. Do not open a public issue.

## Scope and limits

Yearline is a static page. It makes no network requests, and its Content Security Policy blocks them.

The calendar is stored unencrypted in your browser's local storage. When opened from disk (`file://`), some browsers share that storage with other local HTML files, so do not open untrusted HTML files from your computer in the same browser profile.
