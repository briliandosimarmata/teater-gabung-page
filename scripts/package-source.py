"""Package source for Docker or Hostinger using an explicit list of project paths."""

import argparse
from pathlib import Path, PurePosixPath
import re
import tarfile
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parent.parent
SOURCE_PATHS = (
    '.dockerignore', '.env.example', '.gitignore', '.npmrc', '.nvmrc',
    'AGENTS.md', 'CLAUDE.md', 'Dockerfile', 'README.md', 'app', 'components',
    'components.json', 'compose.yaml', 'db', 'deploy', 'docs', 'drizzle',
    'drizzle.config.ts', 'eslint.config.mjs', 'hooks', 'lib', 'licenses',
    'next.config.ts', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml',
    'postcss.config.mjs', 'public', 'scripts', 'tests', 'tsconfig.json', 'vendor',
)


REQUIRED_ROUTE = 'app/api/admin/backups/route.ts'


def excluded(path):
    if path.parts[:2] == ('tests', 'results'):
        return True
    if path.name == '.DS_Store' or path.name == '__pycache__':
        return True
    if path.name.startswith('.env') and path.parts != ('.env.example',):
        return True
    if path.suffix == '.sql':
        migration_dirs = (PurePosixPath('db/mysql'), PurePosixPath('drizzle'))
        numbered_migration = re.fullmatch(r'[0-9]{4}_.*\.sql', path.name)
        return path.parent not in migration_dirs or not numbered_migration
    return False


def source_only(member):
    if excluded(PurePosixPath(member.name)):
        return None
    if not (member.isfile() or member.isdir()):
        raise ValueError(f'Path bukan file atau direktori biasa: {member.name}')
    member.uid = member.gid = 0
    member.uname = member.gname = 'root'
    return member


def zip_source(archive, file):
    relative = file.relative_to(ROOT).as_posix()
    if excluded(PurePosixPath(relative)):
        return
    if file.is_symlink():
        raise ValueError(f'Path berupa symlink: {relative}')
    if file.is_dir():
        for child in sorted(file.iterdir()):
            zip_source(archive, child)
    elif file.is_file():
        archive.write(file, relative)
    else:
        raise ValueError(f'Path bukan file atau direktori biasa: {relative}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path, help='Tujuan .zip atau .tar.gz yang belum ada')
    args = parser.parse_args()
    is_zip = args.archive.suffix == '.zip'
    if not is_zip and not args.archive.name.endswith('.tar.gz'):
        parser.error('Pilih .zip atau .tar.gz.')

    with args.archive.open('xb') as output:
        try:
            if is_zip:
                with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
                    for name in SOURCE_PATHS:
                        zip_source(archive, ROOT / name)
                    archive.getinfo(REQUIRED_ROUTE)
            else:
                with tarfile.open(fileobj=output, mode='w:gz') as archive:
                    for name in SOURCE_PATHS:
                        archive.add(ROOT / name, arcname=name, filter=source_only)
                output.flush()
                with tarfile.open(args.archive, mode='r:gz') as archive:
                    archive.getmember(REQUIRED_ROUTE)
        except BaseException:
            args.archive.unlink()
            raise


if __name__ == '__main__':
    main()
