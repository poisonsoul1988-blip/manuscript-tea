using System;
using System.Diagnostics;
using System.Text;

// Delegate to the real Linux Docker CLI without exposing the daemon over TCP.
internal static class DockerWsl
{
    private static int Main(string[] args)
    {
        var start = new ProcessStartInfo("wsl.exe");
        start.UseShellExecute = false;
        var arguments = new StringBuilder("--distribution Ubuntu-24.04 --user root --exec docker");
        foreach (var argument in args) arguments.Append(" ").Append(Quote(MapPath(argument)));
        start.Arguments = arguments.ToString();
        var inherited = Environment.GetEnvironmentVariable("WSLENV");
        start.EnvironmentVariables["WSLENV"] = (String.IsNullOrEmpty(inherited) ? "" : inherited + ":") + "COMPOSE_PROJECT_NAME:POSTGRES_PORT:POSTGRES_TEST_PORT:PRIVATE_STORAGE_S3_PORT";
        using (var process = Process.Start(start))
        {
            process.WaitForExit();
            return process.ExitCode;
        }
    }

    private static string Quote(string value)
    {
        var result = new StringBuilder("\"");
        var slashes = 0;
        foreach (var character in value)
        {
            if (character == '\\') { slashes++; continue; }
            result.Append('\\', character == '"' ? slashes * 2 + 1 : slashes);
            result.Append(character);
            slashes = 0;
        }
        result.Append('\\', slashes * 2);
        return result.Append('"').ToString();
    }

    private static string MapPath(string value)
    {
        if (value.Length >= 3 && Char.IsLetter(value[0]) && value[1] == ':' && (value[2] == '\\' || value[2] == '/'))
            return "/mnt/" + Char.ToLowerInvariant(value[0]) + value.Substring(2).Replace('\\', '/');
        return value;
    }
}
