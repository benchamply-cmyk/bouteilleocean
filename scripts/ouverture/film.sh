# enc.sh <images> <sortie> <crf>
ffmpeg -y -loglevel error -framerate 30 -i $1/%04d.png -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -profile:v high -preset veryslow -tune animation -crf $3 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -g 60 -movflags +faststart -an $2; ls -l $2
