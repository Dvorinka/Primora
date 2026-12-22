package config

import (
	"os"
	"strings"
)

const (
	envPrefix       = "GRILLE_"
	legacyEnvPrefix = "PRIMORA_"
)

// adoptLegacyEnv maps PRIMORA_* onto GRILLE_* so an .env written before the
// rename keeps working. PRIMORA_ENCRYPTION_KEY matters most: without it every
// stored credential would be unreadable. An explicit GRILLE_* value wins.
func adoptLegacyEnv() {
	for _, entry := range os.Environ() {
		name, value, _ := strings.Cut(entry, "=")
		suffix, ok := strings.CutPrefix(name, legacyEnvPrefix)
		if ok && value != "" && os.Getenv(envPrefix+suffix) == "" {
			_ = os.Setenv(envPrefix+suffix, value)
		}
	}
}
