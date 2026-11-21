param(
    [int]$Port = 8080
)

$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $rootDir) {
    $rootDir = "C:\Users\LENOVO\.gemini\antigravity\scratch\the-gilded-page"
}

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".htm"  = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".jpeg" = "image/jpeg"
    ".webp" = "image/webp"
    ".gif"  = "image/gif"
    ".svg"  = "image/svg+xml"
    ".ico"  = "image/x-icon"
}

$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:" + $Port + "/"
$listener.Prefixes.Add($prefix)

try {
    $listener.Start()
} catch {
    Write-Error ("Failed to start listener on " + $prefix + " : " + $_.Exception.Message)
    exit 1
}

Write-Host "========================================================="
Write-Host " THE GILDED PAGE — LOCAL WEB SERVER RUNNING"
Write-Host (" Open your browser at: " + $prefix)
Write-Host (" Serving root: " + $rootDir)
Write-Host "========================================================="

while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        $urlPath = $request.Url.LocalPath
        if ($urlPath -eq "/" -or [string]::IsNullOrEmpty($urlPath)) {
            $urlPath = "/index.html"
        }

        $decoded = [System.Uri]::UnescapeDataString($urlPath.TrimStart("/"))
        $localRel = $decoded.Replace("/", [System.IO.Path]::DirectorySeparatorChar)
        $filePath = [System.IO.Path]::Combine($rootDir, $localRel)

        if ([System.IO.File]::Exists($filePath)) {
            $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
            $contentType = "application/octet-stream"
            if ($mimeTypes.ContainsKey($ext)) {
                $contentType = $mimeTypes[$ext]
            }
            $response.ContentType = $contentType
            $response.StatusCode = 200

            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
            Write-Host ("[200] " + $urlPath)
        } else {
            $response.StatusCode = 404
            $errBytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $response.ContentType = "text/plain; charset=utf-8"
            $response.ContentLength64 = $errBytes.Length
            $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
            Write-Host ("[404] " + $urlPath)
        }

        $response.OutputStream.Close()
    } catch {
        # Continue loop on client disconnect
    }
}
