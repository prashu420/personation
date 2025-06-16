#!/bin/bash

# This script helps set up Docker volumes correctly for your Next.js application
# Run this before starting your Docker container

# Create directories if they don't exist
mkdir -p ./public/uploads/original
mkdir -p ./public/uploads/revised
mkdir -p ./public/voice_notes

# Ensure directories have the right permissions
chmod -R 755 ./public

echo "Local directories created and permissions set. Now you can run your Docker container." 