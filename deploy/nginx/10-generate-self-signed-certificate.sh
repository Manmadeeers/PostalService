#!/bin/sh
set -eu

certificate_directory=/etc/nginx/certs
certificate_file="${certificate_directory}/postal-service.crt"
private_key_file="${certificate_directory}/postal-service.key"

if [ -s "${certificate_file}" ] && [ -s "${private_key_file}" ]; then
  exit 0
fi

mkdir -p "${certificate_directory}"
umask 077

openssl req \
  -x509 \
  -nodes \
  -newkey rsa:2048 \
  -sha256 \
  -days "${SSL_CERT_DAYS:-3650}" \
  -keyout "${private_key_file}" \
  -out "${certificate_file}" \
  -subj "${SSL_CERT_SUBJECT:-/CN=localhost}" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

chmod 600 "${private_key_file}"
chmod 644 "${certificate_file}"
