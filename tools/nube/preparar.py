#!/usr/bin/env python3
"""Rico y Más: prepara la aplicación de las migraciones en el Supabase compartido.

Las 25 migraciones pesan ~2,5 MB y no caben en una llamada de apply_migration
escrita a mano. Por eso se aplican así, una a una y sin copiar su texto:

1. descarga.sql: encola con pg_net un GET por archivo al commit FIJADO del
   repo público (raw.githubusercontent.com/<repo>/<sha>/...). Solo encola
   peticiones: no crea ni cambia nada de la base.
2. Por archivo, un bloque que busca en net._http_response la respuesta cuyo
   sha256 es el del archivo en ese commit y la ejecuta. Si no está o el hash
   no coincide, falla sin tocar nada. Se aplica con apply_migration y el
   nombre del archivo, y después se comprueba la huella de Tumbo.

Uso:
  python3 tools/nube/preparar.py <sha-del-commit> <carpeta-salida>
Escribe <salida>/descarga.sql, <salida>/NN_<archivo>.sql (el bloque) y
<salida>/lista.tsv (archivo, sha256, bytes).
El commit tiene que estar publicado y sus migraciones ser las del disco.
"""
import hashlib
import pathlib
import subprocess
import sys

REPO = 'rengifojjrr/rico-y-mas'
RAIZ = pathlib.Path(__file__).resolve().parents[2]
TABLA = 'net._http_response'


def bloque(nombre, sha, n, tabla=TABLA):
    return f"""-- Rico y Más · {nombre}
-- Ejecuta el archivo supabase/migrations/{nombre} descargado con pg_net del
-- commit fijado, solo si su sha256 coincide ({n} bytes).
do $rym_envoltorio$
declare
  b text;
begin
  select r.content into b
  from {tabla} r
  where r.status_code = 200
    and octet_length(r.content) = {n}
    and encode(extensions.digest(convert_to(r.content, 'UTF8'), 'sha256'), 'hex') = '{sha}'
  order by r.id desc
  limit 1;
  if b is null then
    raise exception 'No está descargada la migración {nombre} (sha256 {sha}): vuelve a correr la descarga.';
  end if;
  execute b;
end
$rym_envoltorio$;
"""


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    sha, salida = sys.argv[1], pathlib.Path(sys.argv[2])
    if len(sha) != 40:
        sys.exit('El commit va completo (40 caracteres).')
    salida.mkdir(parents=True, exist_ok=True)
    archivos = sorted((RAIZ / 'supabase' / 'migrations').glob('*.sql'))
    lineas, gets = [], []
    for i, f in enumerate(archivos, 1):
        rel = f.relative_to(RAIZ).as_posix()
        enviado = subprocess.run(['git', '-C', str(RAIZ), 'show', f'{sha}:{rel}'], capture_output=True, check=True).stdout
        if enviado != f.read_bytes():
            sys.exit(f'{rel} en el disco no es el del commit {sha}.')
        h = hashlib.sha256(enviado).hexdigest()
        (salida / f'{i:02d}_{f.name}').write_text(bloque(f.name, h, len(enviado)), encoding='utf-8')
        lineas.append(f'{f.name}\t{h}\t{len(enviado)}')
        gets.append(f"  ('{f.name}', net.http_get(url := 'https://raw.githubusercontent.com/{REPO}/{sha}/{rel}', "
                    f"timeout_milliseconds := 60000))")
    (salida / 'descarga.sql').write_text(
        f'-- Rico y Más: descarga con pg_net de las {len(archivos)} migraciones del commit {sha}.\n'
        '-- Solo encola peticiones GET (net.http_request_queue); no crea ni cambia nada.\n'
        'select archivo, solicitud from (values\n' + ',\n'.join(gets) + '\n) as d(archivo, solicitud);\n',
        encoding='utf-8')
    (salida / 'lista.tsv').write_text('\n'.join(lineas) + '\n', encoding='utf-8')
    valores = ',\n'.join(f"  ('{l.split(chr(9))[0]}', '{l.split(chr(9))[1]}', {l.split(chr(9))[2]})" for l in lineas)
    (salida / 'comprobar-descarga.sql').write_text(
        '-- Solo lectura: ¿llegó cada migración con su sha256? (no lee respuestas ajenas: filtra por tamaño y hash)\n'
        'select x.archivo, exists (select 1 from net._http_response r where r.status_code = 200\n'
        '  and octet_length(r.content) = x.bytes\n'
        "  and encode(extensions.digest(convert_to(r.content, 'UTF8'), 'sha256'), 'hex') = x.sha256) as descargada\n"
        'from (values\n' + valores + '\n) as x(archivo, sha256, bytes) order by 1;\n', encoding='utf-8')
    print(f'{len(archivos)} migraciones del commit {sha} en {salida}')


if __name__ == '__main__':
    main()
