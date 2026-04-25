// Docker container status via `docker ps` — gracefully handles Docker not running

export interface ContainerInfo {
  id:     string;
  name:   string;
  image:  string;
  status: string;
  ports:  string;
}

export async function handleDockerStatus(): Promise<Response> {
  try {
    const proc = Bun.spawn(
      ["docker", "ps", "-a", "--format",
       "{{.ID}}\t{{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}"],
      { stdout: "pipe", stderr: "pipe" }
    );

    const [out, err] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
    ]);
    await proc.exited;

    if (proc.exitCode !== 0) {
      return new Response(
        JSON.stringify({ error: err.trim() || "docker not available", containers: [] }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    const containers: ContainerInfo[] = out
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [id = "", name = "", image = "", status = "", ports = ""] = line.split("\t");
        return { id, name, image, status, ports };
      });

    return new Response(JSON.stringify({ error: null, containers }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return new Response(
      JSON.stringify({ error: "docker not available", containers: [] }),
      { headers: { "Content-Type": "application/json" } }
    );
  }
}
