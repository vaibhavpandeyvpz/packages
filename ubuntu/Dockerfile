FROM ubuntu:26.04
ARG APP
COPY ubuntu/${APP}/debian/control /tmp/control
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends build-essential fakeroot dpkg-dev zstd $(sed -n 's/^Build-Depends: //p' /tmp/control | sed -E 's/ \([^)]*\)//g;s/,//g;s/debhelper-compat/debhelper/') && useradd -m builder
USER builder
WORKDIR /home/builder
CMD ["bash", "-ec", "dpkg-source -x /source/*.dsc app; cd app; dpkg-buildpackage -b -us -uc -j3; dpkg-deb -f ../${NAME}_*.deb Package Version Architecture"]
