//>nul 2>nul||@goto :debut
/*
:debut
@echo off
setlocal
cls
title BHVA Impression
echo.
echo   BHVA Impression : installation sur ce PC...
echo.
set "DOSSIER=%LOCALAPPDATA%\BHVA-Impression"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" goto :pasdenet
taskkill /f /im BHVA-Impression.exe >nul 2>nul
if not exist "%DOSSIER%" mkdir "%DOSSIER%"
ping -n 2 127.0.0.1 >nul
"%CSC%" /nologo /codepage:65001 /target:winexe /optimize+ /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Management.dll /r:System.Web.Extensions.dll "/out:%DOSSIER%\BHVA-Impression.exe" "%~f0" > "%DOSSIER%\installation.txt" 2>&1
if errorlevel 1 goto :rate
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "BHVA Impression" /t REG_SZ /d "\"%DOSSIER%\BHVA-Impression.exe\"" /f >nul
if errorlevel 1 goto :rate
start "" "%DOSSIER%\BHVA-Impression.exe"
echo   C'est installe. Le programme demarrera tout seul avec Windows.
echo.
echo   Retournez dans BHVA Gestion : Reglages, carte "Imprimantes de ce PC",
echo   puis touchez "Relier ce PC".
echo.
pause
exit /b 0
:pasdenet
echo   Il manque un composant de Windows (.NET Framework 4).
echo   Prenez cette fenetre en photo et envoyez-la a Claude.
echo.
pause
exit /b 1
:rate
echo   L'installation n'a pas marche. Prenez cette fenetre en photo :
echo.
type "%DOSSIER%\installation.txt"
echo.
pause
exit /b 1
*/
// BHVA Impression : reçoit les pages de BHVA Gestion (ouvert dans Chrome sur ce PC) et les envoie
// directement à l'imprimante demandée, sans fenêtre d'impression.
// - n'écoute que sur ce PC (127.0.0.1) et ne répond qu'au site de BHVA Gestion ;
// - C# 5 : compilé à l'installation par le compilateur fourni avec Windows.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Printing;
using System.Globalization;
using System.IO;
using System.Management;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

static class BhvaImpression
{
    const string VERSION = "1.0";
    const int PORT = 18259;
    const string SITE = "https://bhva59-dev.github.io";
    const int TAILLE_MAX = 200 * 1024 * 1024;
    static readonly object Tour = new object();
    static readonly Dictionary<string, object> Faites = new Dictionary<string, object>();

    static void Main()
    {
        TcpListener ecoute = new TcpListener(IPAddress.Loopback, PORT);
        try { ecoute.Start(); } catch (SocketException) { return; }   // déjà lancé
        while (true)
        {
            try
            {
                TcpClient c = ecoute.AcceptTcpClient();
                Thread t = new Thread(delegate() { Servir(c); });
                t.IsBackground = true; t.Start();
            }
            catch (Exception) { Thread.Sleep(200); }
        }
    }

    /* ---------- échange avec la page ---------- */
    static void Servir(TcpClient c)
    {
        using (c)
        {
            try
            {
                c.ReceiveTimeout = 30000; c.SendTimeout = 30000;
                NetworkStream s = c.GetStream();
                string tete = LireEntete(s); if (tete == null) return;
                string[] lignes = tete.Split(new[] { "\r\n" }, StringSplitOptions.None);
                string[] demande = lignes[0].Split(' '); if (demande.Length < 2) return;
                Dictionary<string, string> h = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (int i = 1; i < lignes.Length; i++) { int p = lignes[i].IndexOf(':'); if (p > 0) h[lignes[i].Substring(0, p).Trim()] = lignes[i].Substring(p + 1).Trim(); }
                string origine, hote;
                h.TryGetValue("Origin", out origine); h.TryGetValue("Host", out hote);
                if (origine != SITE || hote != "127.0.0.1:" + PORT) { Repondre(s, "403 Forbidden", null, false); return; }
                if (demande[0] == "OPTIONS") { Repondre(s, "204 No Content", null, true); return; }
                object r;
                if (demande[0] == "GET" && demande[1] == "/etat") r = Etat();
                else if (demande[0] == "POST" && demande[1] == "/imprimer")
                {
                    string l; int n;
                    if (!h.TryGetValue("Content-Length", out l) || !int.TryParse(l, out n) || n <= 0 || n > TAILLE_MAX) { Repondre(s, "413 Payload Too Large", null, true); return; }
                    byte[] corps = new byte[n]; int lu = 0;
                    while (lu < n) { int k = s.Read(corps, lu, n - lu); if (k <= 0) return; lu += k; }
                    r = Imprimer(Encoding.UTF8.GetString(corps));
                }
                else { Repondre(s, "404 Not Found", null, true); return; }
                Repondre(s, "200 OK", Json().Serialize(r), true);
            }
            catch (Exception) { }   // la page a été fermée : rien à répondre
        }
    }

    static string LireEntete(Stream s)
    {
        List<byte> b = new List<byte>();
        while (b.Count < 32768)
        {
            int x = s.ReadByte(); if (x < 0) return null;
            b.Add((byte)x); int n = b.Count;
            if (n >= 4 && b[n - 1] == 10 && b[n - 2] == 13 && b[n - 3] == 10 && b[n - 4] == 13) return Encoding.ASCII.GetString(b.ToArray(), 0, n - 4);
        }
        return null;
    }

    static void Repondre(Stream s, string code, string json, bool permis)
    {
        byte[] corps = Encoding.UTF8.GetBytes(json ?? "");
        StringBuilder t = new StringBuilder("HTTP/1.1 " + code + "\r\n");
        if (permis)
            t.Append("Access-Control-Allow-Origin: " + SITE + "\r\nVary: Origin\r\nAccess-Control-Allow-Methods: GET, POST\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Private-Network: true\r\n");
        t.Append("Content-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: " + corps.Length + "\r\nConnection: close\r\n\r\n");
        byte[] tete = Encoding.ASCII.GetBytes(t.ToString());
        s.Write(tete, 0, tete.Length); s.Write(corps, 0, corps.Length); s.Flush();
    }

    static JavaScriptSerializer Json() { JavaScriptSerializer j = new JavaScriptSerializer(); j.MaxJsonLength = int.MaxValue; return j; }

    static Dictionary<string, object> Dire(bool ok, string message)
    {
        Dictionary<string, object> r = new Dictionary<string, object>(); r["ok"] = ok; r["message"] = message; return r;
    }

    static List<string> Noms() { List<string> l = new List<string>(); foreach (string n in PrinterSettings.InstalledPrinters) l.Add(n); return l; }

    static object Etat()
    {
        Dictionary<string, object> r = new Dictionary<string, object>();
        r["version"] = VERSION; r["imprimantes"] = Noms(); return r;
    }

    /* ---------- impression ---------- */
    class Page { public double W, H; public byte[] Image; }

    static object Imprimer(string json)
    {
        string id = null;
        try
        {
            Dictionary<string, object> d = Json().Deserialize<Dictionary<string, object>>(json);
            id = Regex.Replace(Convert.ToString(d["id"]), "[^A-Za-z0-9-]", "");
            string nom = Convert.ToString(d["imprimante"]);
            List<Page> pages = new List<Page>();
            foreach (object o in (System.Collections.IEnumerable)d["pages"])
            {
                Dictionary<string, object> p = (Dictionary<string, object>)o;
                Page g = new Page();
                g.W = Convert.ToDouble(p["w"], CultureInfo.InvariantCulture); g.H = Convert.ToDouble(p["h"], CultureInfo.InvariantCulture);
                g.Image = Convert.FromBase64String(Convert.ToString(p["image"])); pages.Add(g);
            }
            if (id.Length == 0 || pages.Count == 0) return Dire(false, "Rien à imprimer.");
            if (!Noms().Contains(nom)) return Dire(false, "L'imprimante « " + nom + " » n'existe plus dans Windows. Choisissez-la de nouveau dans Réglages.");
            string document = "BHVA " + id;
            lock (Tour)
            {
                if (Faites.ContainsKey(id)) return Dire(true, "Déjà envoyé.");   // jamais deux fois la même demande
                Reveiller(nom);
                Lancer(nom, document, pages);
                Faites[id] = true;
            }
            string souci = Suivre(nom, document);
            return souci == null ? Dire(true, "Envoyé sur « " + nom + " ».") : Dire(false, souci);
        }
        catch (Exception e) { return Dire(false, "Windows a refusé l'impression : " + e.Message); }
    }

    static int Centiemes(double mm) { return (int)Math.Round(mm / 25.4 * 100); }

    /* le format connu du pilote s'il existe (62 x 100, A4…), sinon un format sur mesure */
    static PaperSize Papier(PrinterSettings reglages, double w, double h, out bool couche)
    {
        int cw = Centiemes(w), ch = Centiemes(h); couche = false;
        foreach (PaperSize t in reglages.PaperSizes) if (Math.Abs(t.Width - cw) <= 4 && Math.Abs(t.Height - ch) <= 4) return t;
        foreach (PaperSize t in reglages.PaperSizes) if (Math.Abs(t.Width - ch) <= 4 && Math.Abs(t.Height - cw) <= 4) { couche = true; return t; }
        return new PaperSize("BHVA " + w + " x " + h, cw, ch);
    }

    static void Lancer(string nom, string document, List<Page> pages)
    {
        int n = 0;
        using (PrintDocument doc = new PrintDocument())
        {
            doc.DocumentName = document;
            doc.PrinterSettings.PrinterName = nom;
            doc.PrintController = new StandardPrintController();   // sans petite fenêtre « impression en cours »
            doc.DefaultPageSettings.Margins = new Margins(0, 0, 0, 0);
            bool large; doc.DefaultPageSettings.PaperSize = Papier(doc.PrinterSettings, pages[0].W, pages[0].H, out large);
            doc.DefaultPageSettings.Landscape = large;
            doc.QueryPageSettings += delegate(object o, QueryPageSettingsEventArgs e)
            {
                bool couche; e.PageSettings.PaperSize = Papier(doc.PrinterSettings, pages[n].W, pages[n].H, out couche);
                e.PageSettings.Landscape = couche;
            };
            doc.PrintPage += delegate(object o, PrintPageEventArgs e)
            {
                Page p = pages[n];
                using (MemoryStream m = new MemoryStream(p.Image))
                using (Image image = Image.FromStream(m))
                {
                    e.Graphics.PageUnit = GraphicsUnit.Display;   // centièmes de pouce
                    e.Graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    e.Graphics.PixelOffsetMode = PixelOffsetMode.HighQuality;
                    // l'origine est au bord de la zone imprimable : on revient au bord du papier
                    e.Graphics.DrawImage(image, new RectangleF(-e.PageSettings.HardMarginX, -e.PageSettings.HardMarginY, (float)(p.W / 25.4 * 100), (float)(p.H / 25.4 * 100)));
                }
                n++; e.HasMorePages = n < pages.Count;
            };
            doc.Print();
        }
    }

    /* ---------- état de l'imprimante (Windows) ---------- */
    static string Sql(string v) { return v.Replace("\\", "\\\\").Replace("'", "\\'"); }

    static ManagementObject Un(string requete)
    {
        using (ManagementObjectSearcher q = new ManagementObjectSearcher(requete))
            foreach (ManagementObject o in q.Get()) return o;
        return null;
    }

    /* Windows passe parfois l'imprimante en « hors connexion » et l'y laisse : on la remet en ligne avant d'imprimer */
    static void Reveiller(string nom)
    {
        try
        {
            ManagementObject p = Un("SELECT * FROM Win32_Printer WHERE Name = '" + Sql(nom) + "'");
            if (p != null && Convert.ToBoolean(p["WorkOffline"])) { p["WorkOffline"] = false; p.Put(); }
        }
        catch (Exception) { }
    }

    /* null = parti (ou en cours) ; sinon, la phrase à montrer à l'employé, et la demande est retirée de la file
       pour que rien ne sorte en double plus tard */
    static string Suivre(string nom, string document)
    {
        try
        {
            const int ERREUR = 2, HORS = 32, PAPIER = 64, BLOQUE = 512, AIDE = 1024;
            DateTime debut = DateTime.UtcNow; DateTime? depuis = null;
            while (true)
            {
                ManagementObject job = Un("SELECT * FROM Win32_PrintJob WHERE Document = '" + Sql(document) + "'");
                if (job == null) return null;
                int etat = Convert.ToInt32(job["StatusMask"] ?? 0);
                if ((etat & (ERREUR | HORS | PAPIER | BLOQUE | AIDE)) != 0) { if (depuis == null) depuis = DateTime.UtcNow; } else depuis = null;
                bool coince = depuis != null && (DateTime.UtcNow - depuis.Value).TotalSeconds >= 6;
                bool fini = (DateTime.UtcNow - debut).TotalSeconds >= 15;
                bool muette = (coince || fini) && Injoignable(nom);
                if (coince || muette)
                {
                    bool retire = true; try { job.Delete(); } catch (Exception) { retire = false; }
                    string quoi = (etat & PAPIER) != 0 ? "n'a plus de papier"
                        : muette || (etat & HORS) != 0 ? "est éteinte ou déconnectée" : "est bloquée (capot, papier ou voyant rouge)";
                    return "« " + nom + " » " + quoi + ". " + (retire ? "L'impression est annulée : remettez-la en route, puis appuyez de nouveau sur Imprimer." : "L'impression attend dans la file de Windows : elle partira quand l'imprimante sera rallumée.");
                }
                if (fini) return null;
                Thread.Sleep(700);
            }
        }
        catch (Exception) { return null; }   // état illisible : Windows a accepté l'impression
    }

    /* vrai seulement pour une imprimante réseau dont l'adresse ne répond plus du tout */
    static bool Injoignable(string nom)
    {
        try
        {
            ManagementObject p = Un("SELECT * FROM Win32_Printer WHERE Name = '" + Sql(nom) + "'"); if (p == null) return false;
            ManagementObject port = Un("SELECT * FROM Win32_TCPIPPrinterPort WHERE Name = '" + Sql(Convert.ToString(p["PortName"])) + "'"); if (port == null) return false;
            string adresse = Convert.ToString(port["HostAddress"]); if (adresse.Length == 0) return false;
            using (Ping ping = new Ping()) if (ping.Send(adresse, 1500).Status == IPStatus.Success) return false;
            using (TcpClient c = new TcpClient())
            {
                IAsyncResult a = c.BeginConnect(adresse, Convert.ToInt32(port["PortNumber"] ?? 9100), null, null);
                return !(a.AsyncWaitHandle.WaitOne(1500) && c.Connected);
            }
        }
        catch (Exception) { return false; }
    }
}
