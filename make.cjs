const fs = require("fs");
let js = require("esbuild").buildSync({
  entryPoints: ["game.js"],
  loader: { ".glb": "binary", ".png": "dataurl", ".jpg": "dataurl" },
  bundle: true,
  minify: true,
  write: false,
}).outputFiles[0].text;
fs.writeFileSync(
  "Flyby NYC.html",
  fs
    .readFileSync("base.html", "utf8")
    .replace(
      "</body>",
      () =>
        "<!-- " +
        [
          "THREE-LICENSE.txt",
          "AvatarLicense.txt",
          "THIRD_PARTY_NOTICES.md",
          "CDLA.txt",
          "Apache.txt",
          "Sources.md",
        ]
          .map((f) => fs.readFileSync(f, "utf8"))
          .join("\n") +
        " --></body>",
    )
    .replace("GAMECODE", () =>
      js
        .replace("CITYDATA", () => fs.readFileSync("city.json", "utf8"))
        .replaceAll("</script", "<\\/script"),
    ),
);
