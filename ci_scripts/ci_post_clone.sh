#!/bin/sh
# Xcode Cloud — tras clonar el repo, instala las dependencias de Node para que SPM
# pueda resolver los paquetes LOCALES de Capacitor (node_modules/@capacitor-firebase/app,
# @capacitor-firebase/messaging, @capacitor/splash-screen, …), que no se versionan
# (node_modules está en .gitignore). Sin esto, el build falla con:
#   "Could not resolve package dependencies: the package at
#    '/Volumes/workspace/repository/node_modules/@capacitor-firebase/app' ... doesn't exist".
set -e

# Node no viene preinstalado en el entorno de Xcode Cloud: se instala por Homebrew.
brew install node@22
export PATH="$(brew --prefix node@22)/bin:$PATH"
node --version
npm --version

# Ubícate en la raíz del repositorio (CI_PRIMARY_REPOSITORY_PATH lo define Xcode Cloud;
# si no estuviera, sube dos niveles desde ios/App/ci_scripts).
cd "${CI_PRIMARY_REPOSITORY_PATH:-$(cd "$(dirname "$0")/../.." && pwd)}"

# Lo crítico: crear node_modules con las versiones exactas del lockfile.
npm ci

# Sincroniza el proyecto iOS con los plugins instalados. No debe tumbar el build si
# falla (el proyecto ya está versionado); lo esencial ya quedó con npm ci.
npx cap sync ios || echo "cap sync fallo (no critico): node_modules ya esta instalado"
