"""Read public HTML with bounded downloads and DNS-pinned connections."""
import http.client
import ipaddress
import socket
from urllib.parse import urljoin, urlsplit

MAX_BYTES = 20 * 1024 * 1024


def fetch(url):
    for _ in range(5):
        target = urlsplit(url)
        if target.scheme not in {"http", "https"} or not target.hostname or target.username or target.password:
            raise ValueError("Enter a public HTTP or HTTPS URL.")
        port = 443 if target.scheme == "https" else 80
        if target.port not in {None, port}:
            raise ValueError("Only standard web ports are supported.")
        addresses = socket.getaddrinfo(target.hostname, port, type=socket.SOCK_STREAM)
        if not addresses or any(not ipaddress.ip_address(item[4][0]).is_global for item in addresses):
            raise ValueError("The URL must resolve to a public address.")
        address = addresses[0][4][0]
        cls = http.client.HTTPSConnection if port == 443 else http.client.HTTPConnection
        connection = cls(target.hostname, port, timeout=8)
        connection._create_connection = lambda _host, timeout, *_: socket.create_connection((address, port), timeout)
        try:
            path = (target.path or "/") + ("?" + target.query if target.query else "")
            connection.request("GET", path, headers={"Accept": "text/html", "User-Agent": "FolioReader/1.0"})
            response = connection.getresponse()
            if response.status in {301, 302, 303, 307, 308} and response.getheader("Location"):
                url = urljoin(url, response.getheader("Location"))
                continue
            if response.status != 200 or response.headers.get_content_type() not in {"text/html", "application/xhtml+xml"}:
                raise ValueError("The URL did not return a readable HTML page.")
            body = response.read(MAX_BYTES + 1)
            if len(body) > MAX_BYTES:
                raise ValueError("The web page exceeds the 20 MB limit.")
            return url, body.decode(response.headers.get_content_charset() or "utf-8", errors="replace").encode()
        finally:
            connection.close()
    raise ValueError("The page redirected too many times.")
