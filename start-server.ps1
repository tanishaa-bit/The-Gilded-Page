$port = 8080
$rootDir = 'C:\Users\LENOVO\.gemini\antigravity\scratch\the-gilded-page'

$mimes = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.webp' = 'image/webp'
    '.svg'  = 'image/svg+xml'
    '.ico'  = 'image/x-icon'
    '.csv'  = 'text/csv; charset=utf-8'
}

$crlf = [string][char]13 + [string][char]10

$endpoint = New-Object System.Net.IPEndPoint([System.Net.IPAddress]::Any, $port)
$server = New-Object System.Net.Sockets.TcpListener($endpoint)

try {
    $server.Start()
} catch {
    Write-Host ('Failed to start on port ' + $port + ': ' + $_.Exception.Message)
    exit 1
}

Write-Host '========================================================='
Write-Host ' THE GILDED PAGE — LOCAL PREVIEW SERVER RUNNING'
Write-Host (' Local Preview URL: http://localhost:' + $port)
Write-Host (' Project Directory: ' + $rootDir)
Write-Host '========================================================='

while ($true) {
    try {
        $client = $server.AcceptTcpClient()
        $stream = $client.GetStream()
        $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII)
        
        $reqLine = $reader.ReadLine()
        if (-not $reqLine) {
            try { $client.Client.Shutdown([System.Net.Sockets.SocketShutdown]::Both) } catch {}
        $client.Close()
            continue
        }

        # Drain HTTP headers
        while ($true) {
            $hdr = $reader.ReadLine()
            if ([string]::IsNullOrEmpty($hdr)) { break }
        }

        $parts = $reqLine.Split(' ')
        if ($parts.Length -lt 2) {
            try { $client.Client.Shutdown([System.Net.Sockets.SocketShutdown]::Both) } catch {}
        $client.Close()
            continue
        }

        $method = $parts[0]
        $rawPath = $parts[1].Split('?')[0]
        if ($rawPath -eq '/' -or [string]::IsNullOrEmpty($rawPath)) {
            $rawPath = '/index.html'
        }

        $relPath = [System.Uri]::UnescapeDataString($rawPath.TrimStart('/'))
        $relPath = $relPath.Replace('/', [System.IO.Path]::DirectorySeparatorChar)
        $targetFile = [System.IO.Path]::Combine($rootDir, $relPath)

        if ([System.IO.File]::Exists($targetFile)) {
            $ext = [System.IO.Path]::GetExtension($targetFile).ToLower()
            $ctype = 'application/octet-stream'
            if ($mimes.ContainsKey($ext)) {
                $ctype = $mimes[$ext]
            }

            $bytes = [System.IO.File]::ReadAllBytes($targetFile)
            $headerText = 'HTTP/1.1 200 OK' + $crlf + 'Content-Type: ' + $ctype + $crlf + 'Content-Length: ' + $bytes.Length + $crlf + 'Access-Control-Allow-Origin: *' + $crlf + 'Connection: close' + $crlf + $crlf
            $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($headerText)
            
            $stream.Write($hdrBytes, 0, $hdrBytes.Length)
            if ($method -ne 'HEAD') {
                $bufSize = 65536
                $offset = 0
                while ($offset -lt $bytes.Length) {
                    $chunk = [System.Math]::Min($bufSize, $bytes.Length - $offset)
                    $stream.Write($bytes, $offset, $chunk)
                    $offset += $chunk
                }
            }
            $stream.Flush()
            Write-Host ('[200] ' + $rawPath + ' (' + $ctype + ')')
        } else {
            $body = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found: ' + $rawPath)
            $headerText = 'HTTP/1.1 404 Not Found' + $crlf + 'Content-Type: text/plain; charset=utf-8' + $crlf + 'Content-Length: ' + $body.Length + $crlf + 'Connection: close' + $crlf + $crlf
            $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($headerText)
            
            $stream.Write($hdrBytes, 0, $hdrBytes.Length)
            if ($method -ne 'HEAD') {
                $stream.Write($body, 0, $body.Length)
            }
            $stream.Flush()
            Write-Host ('[404] ' + $rawPath)
        }

        try { $client.Client.Shutdown([System.Net.Sockets.SocketShutdown]::Both) } catch {}
        $client.Close()
    } catch {
        # Continue on client reset
    }
}
