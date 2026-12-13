"""Package source for Docker deployment using an explicit list of project paths."""

import argparse
from pathlib import Path, PurePosixPath
import tarfile


ROOT = Path(__file__).resolve().parent.parent
SOURCE_PATHS = (
    '.dockerignore', '.env.example', '.gitignore', '.npmrc', '.nvmrc',
    'AGENTS.md', 'CLAUDE.md', 'Dockerfile', 'README.md', 'app', 'components',
    'components.json', 'compose.yaml', 'db', 'deploy', 'docs', 'drizzle',
    'drizzle.config.ts', 'eslint.config.mjs', 'hooks', 'lib', 'licenses',
    'next.config.ts', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml',
    'postcss.config.mjs', 'public', 'scripts', 'tests', 'tsconfig.json', 'vendor',
)


def source_only(member):
    path = PurePosixPath(member.name)
    if path.parts[:2] == ('tests', 'results'):
        return None
    if path.name == '.DS_Store' or path.name == '__pycache__':
        return None
    if path.name.startswith('.env') and path.parts != ('.env.example',):
        return None
    if not (member.isfile() or member.isdir()):
        raise ValueError(f'Path bukan file atau direktori biasa: {member.name}')
    member.uid = member.gid = 0
    member.uname = member.gname = 'root'
    return member


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path, help='Tujuan .tar.gz yang belum ada')
    args = parser.parse_args()

    with args.archive.open('xb') as output:
        try:
            with tarfile.open(fileobj=output, mode='w:gz') as archive:
                for name in SOURCE_PATHS:
                    archive.add(ROOT / name, arcname=name, filter=source_only)
            with tarfile.open(args.archive, mode='r:gz') as archive:
                archive.getmember('app/api/admin/backups/route.ts')
        except BaseException:
            args.archive.unlink()
            raise


if __name__ == '__main__':
    main()
