using System;
using System.IO;
using System.Net;
using System.Text;
using System.Collections.Generic;

class WebServer {
    static Dictionary<string, string> mimeTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html", "text/html; charset=utf-8" },
        { ".htm", "text/html; charset=utf-8" },
        { ".css", "text/css; charset=utf-8" },
        { ".js", "application/javascript; charset=utf-8" },
        { ".json", "application/json; charset=utf-8" },
        { ".png", "image/png" },
        { ".jpg", "image/jpeg" },
        { ".jpeg", "image/jpeg" },
        { ".webp", "image/webp" },
        { ".gif", "image/gif" },
        { ".svg", "image/svg+xml" },
        { ".ico", "image/x-icon" }
    };

    static void Main(string[] args) {
        int port = 8080;
        if (args.Length > 0) int.TryParse(args[0], out port);

        string root = AppDomain.CurrentDomain.BaseDirectory;
        string prefix = "http://localhost:" + port + "/";

        HttpListener listener = new HttpListener();
        listener.Prefixes.Add(prefix);

        try {
            listener.Start();
        } catch (Exception ex) {
            Console.WriteLine("Error starting listener: " + ex.Message);
            return;
        }

        Console.WriteLine("=========================================================");
        Console.WriteLine(" THE GILDED PAGE — LOCAL SERVER");
        Console.WriteLine(" Running at: " + prefix);
        Console.WriteLine(" Root folder: " + root);
        Console.WriteLine("=========================================================");

        while (listener.IsListening) {
            try {
                HttpListenerContext ctx = listener.GetContext();
                HttpListenerRequest req = ctx.Request;
                HttpListenerResponse res = ctx.Response;

                string path = req.Url.LocalPath;
                if (string.IsNullOrEmpty(path) || path == "/") path = "/index.html";

                string rel = Uri.UnescapeDataString(path.TrimStart('/').Replace('/', Path.DirectorySeparatorChar));
                string fullPath = Path.Combine(root, rel);

                if (File.Exists(fullPath)) {
                    string ext = Path.GetExtension(fullPath);
                    string mime = mimeTypes.ContainsKey(ext) ? mimeTypes[ext] : "application/octet-stream";
                    res.ContentType = mime;
                    res.StatusCode = 200;

                    byte[] data = File.ReadAllBytes(fullPath);
                    res.ContentLength64 = data.Length;
                    res.OutputStream.Write(data, 0, data.Length);
                    Console.WriteLine("[200] " + path);
                } else {
                    res.StatusCode = 404;
                    byte[] notFound = Encoding.UTF8.GetBytes("404 Not Found");
                    res.ContentType = "text/plain; charset=utf-8";
                    res.ContentLength64 = notFound.Length;
                    res.OutputStream.Write(notFound, 0, notFound.Length);
                    Console.WriteLine("[404] " + path);
                }
                res.OutputStream.Close();
            } catch {
                // Keep listening
            }
        }
    }
}
