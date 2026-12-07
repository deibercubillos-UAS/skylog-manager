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

cd "$CI_PRIMARY_REPOSITORY_PATH"

# Dependencias exactas del lockfile y sincronización del proyecto iOS con los plugins.
npm ci
npx cap sync ios
