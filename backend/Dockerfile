FROM maven:3.9-eclipse-temurin-21-alpine AS build
WORKDIR /build
COPY pom.xml .
COPY src src
RUN --mount=type=cache,target=/root/.m2 mvn -B package
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /build/target/portal-*.jar portal.jar
USER 10001
EXPOSE 8090
ENTRYPOINT ["java","-jar","portal.jar"]
